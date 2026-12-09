# Spec Delta

## ADDED Requirements

### Requirement: Automatic device selection
The app SHALL use one active gamepad at a time. When SDL reports at least one device recognized as a game controller, the app SHALL use the first such controller and SHALL NOT use generic joystick devices while it is available; a generic joystick SHALL be used only when no recognized controller is present. The active pad SHALL switch automatically when the used pad disconnects or when a recognized controller appears while a generic joystick is active.

#### Scenario: Recognized controller present
- **WHEN** SDL enumerates a recognized game controller together with other joystick devices
- **THEN** buttons, combinations and stick input from the other joystick devices do not drive the app

#### Scenario: Only a generic joystick
- **WHEN** no recognized controller is present and one generic joystick is connected
- **THEN** the app uses that joystick through the standard gamepad mapping

#### Scenario: Recognized controller appears later
- **WHEN** a generic joystick is the active pad and an SDL-recognized controller connects
- **THEN** the app switches the active pad to the recognized controller

## MODIFIED Requirements

### Requirement: Connection status reporting
The app SHALL report the gamepad state — connected, disconnected, or unavailable with the failure cause — to the renderer as a typed IPC event. Connected and disconnected SHALL follow the SDL manager's pad connect/disconnect events. Unavailable SHALL be reported when the SDL backend cannot initialize, or when SDL enumerates a recognized controller that the app cannot open (for example missing input permissions). The settings gamepad page SHALL show the current state, so a working pad, an unplugged pad, and an inaccessible pad are distinguishable.

#### Scenario: Pad plugged in and recognized
- **WHEN** the active pad is opened successfully
- **THEN** the settings gamepad page shows the pad as connected

#### Scenario: Pad unplugged or lost
- **WHEN** the active pad disconnects and no other candidate remains
- **THEN** the settings gamepad page shows the pad as disconnected

#### Scenario: Device cannot be opened
- **WHEN** SDL enumerates a recognized controller but the app cannot open it (for example missing permissions on Linux)
- **THEN** the settings gamepad page shows the pad as unavailable together with the failure cause

#### Scenario: Backend cannot initialize
- **WHEN** the SDL backend fails to load or initialize
- **THEN** gamepad support is unavailable and the settings page shows the cause

## REMOVED Requirements

### Requirement: Device profile selection
**Reason**: Controllers are detected and standardized automatically through SDL2; the fixed gamepad-io profiles no longer exist and a manual profile choice has no effect.
**Migration**: No user action. The device profile selector is removed from the settings and the saved field is ignored; any SDL-supported controller is used as-is.
