# Proposal

## Why

`gamepad-io` opens one hardcoded HID profile (8BitDo Pro 2, Logitech F310/F710) matched by VID/PID, needs per-device `hidraw` permissions and udev rules on Linux, and cannot see any other pad. The roadmap's top items — Pro 3 receiver support, hot-plug/multi-device handling, and the HID access guide — are all consequences of that model.

`gamepad-node` exposes every SDL2-recognized controller through the standard W3C Gamepad API: 2100+ mappings, label-aware standard button indices, hot-plug connect/disconnect events, and no per-device profile. Migration keeps the shipped gamepad behavior (combos, B pass-through, capture mode, stick forwarding) while deleting the profile plumbing and the hidraw setup.

Suitability was verified on this repository's Electron 44.9.3 toolchain (Node 24.22.0): `gamepad-node` 1.5.0 loads, its `@kmamal/sdl` prebuilt addon loads under Electron, and it produces standard 17-button/4-axis snapshots. The SDL mapping for the 8BitDo Pro 2 keeps the printed A/B/X/Y assignment that the app's button names rely on.

Trade-offs accepted: 60 Hz polling instead of HID events (one-frame latency, no missed human-length presses), an ESM-only package loaded via `require(esm)` from the CJS main bundle, and SDL2 native binaries downloaded at install time and unpacked from the asar in packaged builds.

## What Changes

- Replace `gamepad-io` (and its `node-hid`/`mathjs` dependency tree) with `gamepad-node@^1.5.0` in the main process; mark it external in the esbuild bundle.
- Add a fork-owned adapter in `main/src/shortcuts/` that polls Gamepad API snapshots, performs edge detection, and emits the same internal semantics as before: button down/up, combo down/up, and left-stick movement. Combinations become app-managed (all constituent buttons held); `registerCombination` goes away.
- Use one active pad: prefer a pad SDL recognizes as a game controller, fall back to a generic joystick only when no controller is present. This keeps non-pad joystick devices (for example, keyboard control interfaces) from claiming the pad slot while a real controller is connected.
- Remove device profiles end to end: settings profile selector, `GamepadDeviceProfile`, `HostConfig.gamepadDeviceProfile`, profile re-creation, and the profile config migration. A legacy `gamepad.deviceProfile` value in saved configs is ignored and left in place (no config version bump).
- Keep connection status reporting with the same states: connected, disconnected, and unavailable with a cause. Unavailable covers an SDL backend initialization failure and a recognized controller that is present but cannot be opened (for example, missing input permissions on Linux).
- Update Linux setup documentation: SDL reads `/dev/input/event*` through the session's access ACL instead of a per-device `hidraw` node, so the udev rule procedure is replaced by symptoms and checks for evdev access.
- Update the affected specs and the roadmap/README statements about profiles and HID access.

Behavior that must not change: default combos (`R3 + RT`, `L3 + RT`, `L3 + LT`), combo capture mode, the B pass-through rule, left-stick forwarding gated on the active overlay, and a gamepad initialization failure never aborting startup.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `gamepad-device`: device profile selection is removed; one automatically mapped SDL device is used and connection status is driven by the gamepad-node manager and SDL device list.
- `shortcut-hotkeys`: gamepad combination registration and dispatch now run on the gamepad-node adapter; the profile-switch scenario is removed.
- `config-system`: the gamepad `deviceProfile` setting is removed from the config and settings UI; a legacy saved value is ignored.
- `linux-setup-docs`: the `hidraw`/udev gamepad section is replaced by SDL/evdev access guidance and the supported-device statement moves to SDL coverage.

## Impact

Code: `main/package.json` and lockfile, `main/build/script.mjs` (external list), `main/src/shortcuts/Shortcuts.ts` plus a new fork-owned adapter module, `main/src/main.ts`, `ipc/types.ts`, `renderer/src/web/Config.ts`, `renderer/src/web/overlay/gamepad/config.ts`, `renderer/src/web/settings/gamepad.vue`, and `renderer/specs/web/config-migration.test.ts`.

Docs: `README.md`, `docs/kde-setup.md`, `docs/gamepad-roadmap.md`.

Upstream merge impact: `main/package.json`, `main/build/script.mjs`, `main/src/main.ts`, `ipc/types.ts`, `renderer/src/web/Config.ts`, and `Shortcuts.ts` are shared with upstream. Edits stay inside existing fork blocks, use the upstream formatting, and remove fork code rather than restructuring upstream code. The new adapter and its tests are fork-owned files.

Platform impact: directly affects the gamepad feature and Linux input access (X11 and KDE Plasma 6 Wayland); Windows is the primary target and must be regression-tested. macOS is not targeted by the fork; its universal build would need both SDL architectures, which is not validated here.

Out of scope: treating multiple pads as simultaneous input sources (one active pad only), rumble/haptics features, combo binding UX changes, new navigation intents, and macOS verification.
