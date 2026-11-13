# gamepad-device Specification

## Purpose
Gamepad device support layer (`main/src/shortcuts/Shortcuts.ts` + renderer settings): which physical device profiles the app recognizes, the user-selected profile, and reporting of the gamepad connection state so an unrecognized or inaccessible pad is visible instead of silent.

## Requirements

### Requirement: Device profile selection
The app SHALL support the device profiles shipped by `gamepad-io` (8BitDo Pro 2, Logitech F310, Logitech F710), and the settings gamepad page SHALL offer a profile selector among them. The selected profile SHALL be used to create the app's `Gamepad` instance; the default SHALL be 8BitDo Pro 2, preserving shipped behavior.

#### Scenario: User selects a Logitech profile
- **WHEN** the user selects the Logitech F310 profile in the settings and saves
- **THEN** the app creates its `Gamepad` instance from the Logitech F310 profile and combinations register on it

#### Scenario: Default preserves behavior
- **WHEN** the profile setting is untouched or migrated from an older config
- **THEN** the app uses the 8BitDo Pro 2 profile exactly as before this capability

### Requirement: Connection status reporting
The app SHALL report the gamepad connection state — connected, disconnected, or unavailable (device could not be opened, with the failure cause) — to the renderer as a typed IPC event, driven by the `gamepad-io` connect/disconnect events and the initialization outcome. The settings gamepad page SHALL show the current state, so a recognized pad, an unplugged pad, and a permission-blocked pad are distinguishable in the UI.

#### Scenario: Pad plugged in and recognized
- **WHEN** the selected device is opened successfully by the app
- **THEN** the settings gamepad page shows the pad as connected

#### Scenario: Pad unplugged or lost
- **WHEN** the gamepad-io disconnect event fires
- **THEN** the settings gamepad page shows the pad as disconnected

#### Scenario: Device cannot be opened
- **WHEN** opening the HID device fails (for example missing permissions on Linux)
- **THEN** the settings gamepad page shows the pad as unavailable together with the failure cause
