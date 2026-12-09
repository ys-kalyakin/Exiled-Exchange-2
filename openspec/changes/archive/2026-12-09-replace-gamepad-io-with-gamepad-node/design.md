# Design

## Context

See `proposal.md` for motivation. Current state relevant to the approach:

- `Shortcuts` (`main/src/shortcuts/Shortcuts.ts`) owns one `gamepad-io` `Gamepad` instance, a device-profile field, and event subscriptions. It forwards raw buttons, filters combo participants, and dispatches combos; `gamepad-forward.ts` holds the modifier-first arbitration with inline vitest coverage.
- The renderer consumes button names (`A`, `B`, `DPAD_DOWN`, `LB`, …) through `MAIN->CLIENT::gamepad-input` / `gamepad-axis`, stores them in `gamepadCombo` strings and the per-button intent config, and owns the combo-capture UI.
- The main bundle is CJS (esbuild, `main/build/script.mjs`); native dependencies are external and packaged from `node_modules`.
- Verified on this toolchain: `gamepad-node` 1.5.0 loads under Electron 44.9.3 (Node 24.22.0) with its `@kmamal/sdl` prebuilt addon, both in plain Node 22 and under `ELECTRON_RUN_AS_NODE`. It exposes the standard 17-button, 4-axis snapshots. The bundled SDL mapping for the 8BitDo Pro 2 (`a:b1,b:b0,x:b4,y:b3`) keeps the printed A/B/X/Y orientation the current profile uses. A keyboard with a joystick interface on the development machine appears as a generic joystick, not as an SDL-recognized controller.

## Goals / Non-Goals

**Goals:**

- Replace the HID/profile model with automatic SDL detection while keeping the existing IPC contract, button names, combo strings, and renderer behavior.
- One active pad, deterministic selection, hot-plug, and connection status.
- Remove profile config/UI plumbing and the `hidraw` requirement.

**Non-Goals:**

- Simultaneous multi-pad input, rumble features, new navigation intents, combo-binding UX changes.
- macOS validation (the fork does not target it and its universal build would need both SDL architectures).
- Reworking the renderer navigation engine.

## Decisions

### Load `gamepad-node` as an external ESM dependency

`gamepad-node` is ESM-only and loads JSON/controller databases relative to its own module location; bundling it into the CJS main bundle would break those paths and `import.meta`. Add `gamepad-node` to the esbuild `external` list and import it normally; esbuild emits `require("gamepad-node")`, and Electron's Node 24 supports `require(esm)` for this synchronous module graph (verified).

Alternatives: converting the whole main bundle to ESM (broad, touches upstream build code) or vendoring/forking the package (maintenance). Both rejected.

A small ambient module declaration (`main/src/shortcuts/gamepad-node.d.ts`) covers only the API used: `GamepadManager`, its events, the gamepad snapshot shape, and `getSdl()`.

### Use `GamepadManager` directly instead of `installNavigatorShim`

`installNavigatorShim` installs a singleton and creates `globalThis.window` in the main process when absent. Constructing `GamepadManager` directly avoids global shims, keeps a controllable lifecycle, and still provides `getGamepads()`, `gamepadconnected`, and `gamepaddisconnected`.

### Poll at 60 Hz in a fork-owned adapter

The browser API is snapshot-based. A `setInterval` at 16 ms (`unref()`ed) reads `manager.getGamepads()` and feeds a pure state machine. Polling runs for the lifetime of `Shortcuts` because combos must fire while the overlay is passive; it is cheap when no pad is connected.

The adapter lives in a new fork-owned file next to `gamepad-forward.ts` and produces the same events the old library emitted: button down/up, combo down/up, and left-stick movement. Edge detection compares the current snapshot to the previous one.

Ordering per tick: button edges (record press and forward) → combo activation changes → stick change, matching the old DOWN-then-COMBO order the arbitration relies on. A chord completed within one poll emits its modifier before its action keys, so the press-order arbitration does not mistake a same-tick chord for a reverse-order assembly. On a pad switch or disconnect, held state and combo-active state are cleared, and releases are forwarded for buttons that were held so the renderer cannot keep auto-repeating a stale hold.

Alternatives: polling only while the overlay is active (breaks global combos) and using SDL instance events directly (bypasses gamepad-node's standard mapping, more code). Rejected.

### Standard index mapping preserves the app's button names

The adapter maps SDL's standard logical indices to the existing names:

`0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 SELECT, 9 START, 10 L3, 11 R3, 12 DPAD_UP, 13 DPAD_DOWN, 14 DPAD_LEFT, 15 DPAD_RIGHT`; index 16 (guide) is ignored.

SDL maps Nintendo-layout pads by printed label, so the 8BitDo Pro 2's A/B/X/Y keep their current roles; Xbox-style pads map A to the bottom button as before. Triggers arrive as buttons 6/7 with SDL's pressed threshold (0.6). This keeps every saved `gamepadCombo`, capture-mode binding, settings button list, and renderer hint unchanged.

Alternative: positional names (South/East/…) would force a config/UI/IPC migration for no user benefit. Rejected.

### One active pad, controller priority

Each tick, candidates come from `getGamepads()`. A pad is treated as a recognized controller when its `id` matches a name in `getSdl().controller.devices`; otherwise it is a generic joystick. Selection prefers the lowest-index recognized controller and falls back to a generic joystick only when no controller is present. The selection is re-evaluated every tick, so hot-plug and controller-over-joystick priority work without extra state.

Alternatives: first pad blindly (a keyboard joystick can steal the slot), all pads (duplicate events, nondeterministic focus), configurable pad selection (scope). Rejected.

### App-managed combinations

`registerCombination` goes away. The adapter evaluates each registered combo against the held-button set: down when every constituent button is held, up when any is released. `Shortcuts` keeps its combo-to-action map and the existing `gamepad-forward.ts` arbitration unchanged, so reverse-order suppression and capture behavior are preserved.

### Status derived from manager events plus a device heuristic

Connected/disconnected come from manager events and the polled active pad. Unavailable is reported when:

- importing/constructing the backend throws (cause = error message), or
- no pad is usable while `getSdl().controller.devices` lists a recognized controller (cause = device could not be opened; check input device permissions).

The second check is a cheap heuristic because `GamepadManager` swallows device-open errors (it only debug-logs them). It avoids false positives from generic joysticks such as keyboard control interfaces, because those do not appear in the controller device list. The status replay on settings open stays as-is.

### Remove the profile model without a config version bump

Delete `GamepadDeviceProfile`, `HostConfig.gamepadDeviceProfile`, the profile selector, the profile re-creation path, `upgradeGamepadDeviceProfile`, and the version-40 config rung with its test. The removed rung only filled a field that is now ignored, so configs at any version keep loading; a legacy `gamepad.deviceProfile` key stays in the file and has no effect. Do not reuse config version 40 for a future migration — the next rung starts at 41.

### Packaging and install

Add `gamepad-node` (which brings `@kmamal/sdl`) to `dependencies`, remove `gamepad-io` and `node-hid`, and add `@kmamal/sdl` to `allowScripts` because its install script downloads the platform's SDL2 binaries. `npmRebuild: false` is correct (prebuilt N-API). electron-builder's smart unpack must be verified to unpack `@kmamal/sdl` (including `libSDL2`); if it does not, add an explicit `asarUnpack` for that module.

## Risks / Trade-offs

- **`require(esm)` compatibility** → verified with Electron 44.9.3/Node 24.22.0; keep Electron current. A load failure is caught and reported as gamepad-unavailable instead of crashing.
- **Polling misses sub-frame taps** → 16 ms polling is below human press duration and matches the renderer's 80 ms repeat; acceptable. Combos and holds are state-based, so they do not depend on catching every edge.
- **Device-open errors are hidden by the library** → the controller-device heuristic reports unavailable for recognized-but-unopenable pads; a generic joystick with missing permissions still shows disconnected. Documented in the Linux setup page.
- **SDL mapping differences on exotic pads** → standard mapping is broader than the old three profiles; hardware regression covers the 8BitDo Pro 2 and tests A/B/X/Y, triggers, sticks, and dpad. Button names in configs do not change.
- **Native binaries at install time** → CI and developer installs need network access to download SDL2; packaged builds must contain the binaries. Verify the packaged app, not only `npm run dev`.
- **macOS universal builds** → out of scope; architecture coverage is not addressed.
- **Phantom joysticks** → controller-priority selection plus generic-joystick fallback keeps real pads in charge while still supporting unrecognized devices.

## Migration Plan

1. Update `main/package.json`/lockfile and the esbuild externals; confirm the backend loads in dev.
2. Add the adapter and rewrite the `Shortcuts` gamepad blocks around it; keep the IPC names and renderer contract unchanged.
3. Remove the profile plumbing from main, IPC types, renderer config, settings UI, migration rung, and tests.
4. Update README, `docs/kde-setup.md`, and `docs/gamepad-roadmap.md`.
5. Verify: adapter unit tests, main/renderer lint and type-check, renderer tests, packaged Linux build contains the unpacked SDL binaries, then hardware smoke on Windows and Linux (8BitDo Pro 2: face buttons, dpad, both triggers, click sticks, left stick, default combos, combo capture, B pass-through, hot-plug).

Rollback: revert the dependency and adapter commit; button names and combo strings are unchanged, so saved configs remain valid. The removed `deviceProfile` field can be restored by the old code if needed.

## Open Questions

- Whether the 8BitDo Pro 3 USB receiver (`2dc8:3109`) is recognized by the bundled SDL database. The implementation does not depend on it; the hardware task verifies it and the docs list only tested devices rather than promising IDs.
