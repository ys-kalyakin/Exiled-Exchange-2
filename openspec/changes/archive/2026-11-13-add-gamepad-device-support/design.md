# Design

## Context

`gamepad-io` 0.3.2 exports `gamepadConfigs` with exactly three profiles (`eightBitDoPro2`, `logitechF310`, `logitechF710`) and `Gamepad extends EventEmitter` emitting `GamepadEvent.CONNECTED` / `DISCONNECTED` (verified in the package source). The fork instantiates one `Gamepad(gamepadConfigs.eightBitDoPro2)` in the `Shortcuts` constructor (`main/src/shortcuts/Shortcuts.ts:82`); the connect/disconnect events are never subscribed. The gamepad config section lives in `renderer/src/web/Config.ts` (migrated at configVersion 36/37); the settings page is `renderer/src/web/settings/gamepad.vue`. The P0 change (`harden-startup-and-error-surfacing`) already guards `gamepad.start()` failures — this change makes the resulting state visible and selectable. `docs/gamepad-roadmap.md` Phase 1 lists these items as deliberately deferred.

## Goals / Non-Goals

**Goals:**
- User-selectable device profile among the profiles the package ships; default keeps today's behavior.
- Connection state visible in the settings UI, distinguishable: connected / disconnected / unavailable (with cause).
- Linux HID setup documented for the supported device IDs.

**Non-Goals:**
- New profiles in `gamepad-io` (receiver `2dc8:3109`, Xbox, DualSense) — package-level work, separate repo.
- Simultaneous multi-device/hot-plug; rumble.

## Decisions

1. **Single selected profile, not auto-detect-all.** The config gains `gamepad.deviceProfile` (one of the `gamepadConfigs` keys, default `eightBitDoPro2`), applied through a new config migration rung. `Shortcuts` gets a profile-replacement path (`setDeviceProfile`): stop and dispose the old `Gamepad`, create the new one, re-subscribe forwarding/combination handlers, re-register current combos. Alternative — instantiate all three profiles and use whichever connects — rejected: three HID retry loops, ambiguous "which pad is active", and a messier status mapping for no current user demand.
2. **Profile reaches main via the host config.** `HostConfig` gains an additive `gamepadDeviceProfile` field; `Shortcuts.updateActions` (or the host-config handler) applies profile changes through the replacement path. Alternative — a dedicated event — rejected: profile changes already ride the existing save → `update-host-config` flow.
3. **Status event.** `MAIN->CLIENT::gamepad-status` payload `{ state: "connected" | "disconnected" | "unavailable", cause?: string }`, emitted from the initialization outcome and `CONNECTED`/`DISCONNECTED` subscriptions. `settings/gamepad.vue` renders a small indicator next to the page title; the "unavailable" state shows the cause string. No tray/toast.
4. **Docs placement.** A gamepad HID section in the existing Linux setup page (`docs/kde-setup.md`) — it is the capability's owned setup page and already covers Linux prerequisites; a separate page would add sidebar/README churn for one section. The section lists supported profiles and USB IDs (receiver explicitly marked *not yet supported*), the udev/uaccess recipe, and how to look up a device's own ID (`lsusb`, `/dev/hidraw*` symlinks).

## Risks / Trade-offs

- [Profile switch mid-session drops a held combo state] → The replacement path re-registers combos immediately; the gamepad combo filter state is rebuilt from current actions.
- [`HostConfig` is shared with upstream] → Additive optional field, mergeable.
- [F310/F710 behavior unverified on real hardware] → Status indicator + docs state "supported profiles"; verification tasks include device-in-hand checks where available, otherwise the profile logic is verified by unit-level substitution.

## Migration Plan

New configVersion rung fills `gamepad.deviceProfile = "eightBitDoPro2"` for old configs; no other format change. Rollback is a plain revert.

## Open Questions

None material. Exact F310/F710 USB IDs are read from the package's profile JSONs during apply.
