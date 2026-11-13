# Proposal

## Why

The fork's flagship feature only recognizes one physical device: `Shortcuts.ts` hardcodes `gamepadConfigs.eightBitDoPro2` (`main/src/shortcuts/Shortcuts.ts:82`), while `gamepad-io` ships three profiles (8BitDo Pro 2, Logitech F310, F710). Any other controller — and the Pro 2 over its USB receiver (`2dc8:3109`) — is silently dead: no error, no indicator, nothing in the UI. `gamepad-io`'s `CONNECTED`/`DISCONNECTED` events are unused, so users cannot tell whether their pad is recognized at all. On Linux there is also no documentation for HID access (`/dev/hidraw*` udev rules), the most common reason a pad "does nothing" on a fresh system (`docs/gamepad-roadmap.md` Phase 1 defers exactly these items).

## What Changes

- **Device profile setting**: the gamepad config gains a device profile field (default `8BitDo Pro 2`, preserving shipped behavior); the settings gamepad page gets a profile selector among the profiles `gamepad-io` ships.
- **Selected-profile instantiation**: `Shortcuts` creates its `Gamepad` instance from the configured profile instead of the hardcoded `eightBitDoPro2`; changing the profile in settings re-creates the instance (re-registering combos on it).
- **Connection status**: the app subscribes to `CONNECTED`/`DISCONNECTED` gamepad events and reports the connection state to the renderer; the settings gamepad page shows a connected / disconnected / unavailable indicator, with the failure cause when the device cannot be opened (complements the P0 change, which already degrades startup on gamepad failure — this makes the state visible).
- **Linux HID documentation**: the Linux setup docs gain a gamepad HID access section — udev/uaccess setup for the known device IDs (8BitDo Pro 2 `2dc8:6006`, receiver `2dc8:3109`, Logitech F310/F710), symptoms of missing permissions.

Out of scope: profiles for controllers `gamepad-io` does not ship (Xbox, DualSense — requires package-level work in `gamepad-io`), simultaneous multi-device/hot-plug support, a Pro 2 receiver profile (needs a new profile in `gamepad-io`), rumble/feedback.

## Capabilities

### New Capabilities

- `gamepad-device`: gamepad device support layer (`main/src/shortcuts/Shortcuts.ts` + renderer settings) — which device profiles the app recognizes, the user-selected profile, and connection status reporting.

### Modified Capabilities

- `shortcut-hotkeys`: gamepad combinations register on a `Gamepad` instance created from the user-selected device profile (was: always `gamepadConfigs.eightBitDoPro2`).
- `config-system`: the gamepad config section gains the device profile field with a default-preserving migration.
- `linux-setup-docs`: gamepad HID access (udev/uaccess) documentation requirement.

## Impact

- Files: `main/src/shortcuts/Shortcuts.ts`, `ipc/types.ts` (new status event), `renderer/src/web/Config.ts` (gamepad section field + migration rung), `renderer/src/web/settings/gamepad.vue` (profile selector + indicator), `docs/kde-setup.md` or a new docs page.
- **Upstream mergeability**: `Shortcuts.ts` gamepad block, `Config.ts` gamepad section and the settings gamepad page are fork-specific (upstream has no gamepad feature), so merge conflicts are unlikely; `ipc/types.ts` gains one additive event; `docs/kde-setup.md` is fork-only.
- **Gamepad feature**: directly extended — this is the change for it; combo registration behavior otherwise unchanged.
- **Linux (X11/Wayland)**: improved diagnostics and first-time setup (udev docs); no platform-specific branching added.
