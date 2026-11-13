# Tasks

## 1. Config: device profile field

- [x] 1.1 Add `deviceProfile` to the gamepad config section in `renderer/src/web/Config.ts` (values = `gamepadConfigs` keys, default `eightBitDoPro2`) with a new migration rung filling the default for older configs; extend `renderer/specs/web/config-migration.test.ts` with the old-config case. Verify: renderer `npm run test` passes including the new case

## 2. Main: profile-selected Gamepad instance

- [x] 2.1 Add `gamepadDeviceProfile` to `HostConfig` in `ipc/types.ts` and send it from the renderer host-config flow; verify both packages pass `npm run check-types`
- [x] 2.2 Replace the hardcoded `gamepadConfigs.eightBitDoPro2` construction in `main/src/shortcuts/Shortcuts.ts` with the configured profile plus a replacement path (dispose old instance, re-subscribe forwarding handlers, re-register current combos). Verify: with a supported pad, combos fire after a profile switch; with no pad attached, keyboard shortcuts are unaffected; `main` `npm run lint && npm run check-types`

## 3. Connection status

- [x] 3.1 Add `MAIN->CLIENT::gamepad-status` (`{ state, cause? }`) in `ipc/types.ts`; emit from the init outcome and `CONNECTED`/`DISCONNECTED` subscriptions in `Shortcuts`. Verify: connecting and unplugging the pad emits the matching states (log lines)
- [x] 3.2 Render the status indicator (connected / disconnected / unavailable + cause) in `renderer/src/web/settings/gamepad.vue` next to the profile selector added there. Verify in dev: the indicator follows plug/unplug and shows the cause on a permission failure

## 4. Linux HID documentation

- [x] 4.1 Add the gamepad HID section to `docs/kde-setup.md`: supported profiles with USB IDs from the package JSONs (receiver marked not-yet-supported), udev/uaccess recipe, `lsusb`/`hidraw` lookup, missing-permission symptom. Verify: docs site builds and the section renders

## 5. Integration verification

- [x] 5.1 Renderer: `npm run lint && npm run check-types && npm run test`
- [x] 5.2 Main: `npm run lint && npm run check-types`
- [ ] 5.3 Manual smoke with each available pad: profile switch re-registers combos (price check fires once per press), status indicator tracks plug/unplug, default config behaves as before — record results in the change notes

## Workflow follow-up

- Archive via `/opsx:archive add-gamepad-device-support` (syncs deltas into master specs)
- Upstream `gamepad-io`: propose receiver/Xbox/DualSense profiles in the package repo (out of scope here)

## Smoke notes (partial, 2026-11-13, no in-game session)

Environment: Fedora 45 dev machine; 8BitDo Pro 2 attached over Bluetooth
(`/sys/class/hidraw/hidraw9`, `HID_ID=0005:00002DC8:00006006`); udev `uaccess`
grants the user rw on the node (`getfacl` shows `user:helloween:rw-`). No
interactive game/app session was driven, so the in-game checks below are
still open.

Verified without the app (direct `gamepad-io` probe from `main/`, same
`Gamepad` construction path `Shortcuts` uses):

- Pro 2 profile (the default): `start()` succeeds, `GamepadEvent.CONNECTED`
  fires (synchronously inside `start()` — confirms handlers must be attached
  before `start()`, which `attachGamepadHandlers` guarantees), `stop()`
  returns cleanly.
- USB IDs for the docs were read from the package profile JSONs:
  `2dc8:6006` (Pro 2), `046d:c216` (F310), `046d:c219` (F710).

Automated gates that stand in for the hardware checks until the smoke runs:
config migration tests (old-config → default profile), renderer
lint/check-types/test, main lint/check-types, docs build with the new
section rendered.

Still open (needs the app + pad in hand): profile switch in the settings
re-registers combos (price check fires once per press), status indicator
follows plug/unplug and shows the cause on a permission failure, F310/F710
behavior with real hardware.
