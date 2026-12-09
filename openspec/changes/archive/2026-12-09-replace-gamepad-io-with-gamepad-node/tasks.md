# Tasks

## 1. Dependency and module plumbing

- [x] 1.1 Add `gamepad-node@^1.5.0` to `main/package.json`, add `@kmamal/sdl` to `allowScripts`, and update `main/package-lock.json`; verify `cd main && npm install` succeeds and `npm ls gamepad-node @kmamal/sdl` lists both.
- [x] 1.2 Add `gamepad-node` to the esbuild `external` list in `main/build/script.mjs` and add the ambient module declaration used by the adapter; verify `cd main && npm run check-types` passes.
- [x] 1.3 Implement the fork-owned adapter (pad selection, button edge detection, combo activation, left-stick change, disconnect cleanup) with inline vitest coverage for: controller-over-joystick priority, generic-joystick fallback, modifier-first combo activation/release, held-button release on pad loss, and axis change emission; verify `cd main && npx vitest run src/shortcuts/` passes.

## 2. Shortcuts migration

- [x] 2.1 Replace the `gamepad-io` instance and its `registerCombination`/event subscriptions in `main/src/shortcuts/Shortcuts.ts` with the adapter; combinations are evaluated from the held-button set, and capture mode, combo dispatch, B pass-through, and axis forwarding keep their current behavior; verify the adapter tests and `cd main && npm run check-types` pass.
- [x] 2.2 Wire connection status to manager connect/disconnect events plus the recognized-controller-open heuristic, including the status replay when the settings window opens; verify by logging the three states and by a unit test for the unavailable heuristic.
- [x] 2.3 Remove the profile path: `updateGamepadProfile`, profile fields/creation in `Shortcuts`, the `gamepadDeviceProfile` push in `main/src/main.ts`, and `GamepadDeviceProfile`/`gamepadDeviceProfile` from `ipc/types.ts`; verify `cd main && npm run check-types` passes.
- [x] 2.4 Remove `gamepad-io` and `node-hid` from `main/package.json` and the esbuild externals, update the lockfile, and verify `cd main && npm ls gamepad-io node-hid` reports neither while `npm run build` succeeds.

## 3. Renderer config and settings

- [x] 3.1 Remove `deviceProfile` from `GamepadConfig`, `defaultGamepadConfig`, and the `getConfigForHost` push; delete `upgradeGamepadDeviceProfile` and the version-40 rung; verify `cd renderer && npm run check-types` passes.
- [x] 3.2 Update `renderer/specs/web/config-migration.test.ts`: delete the v40 profile migration block and add a case proving a saved `gamepad.deviceProfile` is ignored while the rest of the gamepad section is kept; verify `cd renderer && npx vitest run specs/web/config-migration.test.ts` passes.
- [x] 3.3 Remove the device-profile selector and its imports from `renderer/src/web/settings/gamepad.vue`; verify `cd renderer && npm run lint` and `npm run check-types` pass.

## 4. Documentation

- [x] 4.1 Update `README.md` and `docs/gamepad-roadmap.md` to name gamepad-node/SDL2, drop the 8BitDo Pro 2 profile statement, and remove the completed profile/HID roadmap items; verify no `gamepad-io`, `device profile`, or `hidraw` requirement remains in either file.
- [x] 4.2 Rewrite the gamepad section of `docs/kde-setup.md` around SDL/evdev access: session uaccess is normally sufficient, verify the event-device ACL, add an `input`-subsystem uaccess rule only when needed, list tested devices instead of a fixed profile table; verify the commands are copy-pasteable and the old `hidraw` rule instructions are gone.

## 5. Integration verification

- [x] 5.1 Run `cd renderer && npm run lint && npm run check-types && npm run test`; all pass.
- [x] 5.2 Run `cd main && npm run lint && npm run check-types && npm test -- --run`; all pass.
- [x] 5.3 Build a packaged Linux directory (`cd renderer && npm run make-index-files && npm run build`, then `cd main && npm run build && npx electron-builder --linux dir`); verify `app.asar.unpacked` contains `@kmamal/sdl` with `sdl.node` and `libSDL2`, and the app starts with the backend loaded. If the module is not fully unpacked, add the explicit `asarUnpack` entry and repeat.
- [ ] 5.4 Windows hardware smoke (primary): 8BitDo Pro 2 over USB and Bluetooth — A/B/X/Y, dpad, LT/RT (trigger threshold), L3/R3, left stick navigation, default combos, combo capture, B pass-through while passive, hot-unplug/replug, and connected status; record results.
- [ ] 5.5 Linux hardware smoke on X11 and KDE Plasma 6 Wayland: the same button/axis/status matrix plus access without the old `hidraw` udev rule; simulate permission denial (or a non-readable event device) and verify the settings show unavailable with the device-open cause.
- [ ] 5.6 Check the 8BitDo Pro 3 USB receiver (`2dc8:3109`) recognition result and record it; the docs keep their tested-device wording and do not promise untested IDs.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived specs reflect the new device model.
