# Spec Delta

## MODIFIED Requirements

### Requirement: Gamepad combination registration
The class SHALL register each combination against the app's single active pad (the `gamepad-device` capability) and SHALL derive button presses from standard Gamepad API snapshots polled at a fixed interval. A combination SHALL be active while every constituent button is pressed and inactive when any is released. Gamepad state tracking SHALL be created once for the lifetime of the class, and re-registration when shortcuts re-register SHALL be idempotent: no duplicate events and no failures when a combination is already mapped. The `gamepadCombo` of an entry SHALL come from the renderer configuration (the widget config owning the entry) instead of being hardcoded. When shortcuts re-register, combinations no longer present in the current actions SHALL be removed.

#### Scenario: Game focus cycles
- **WHEN** the game window loses and regains focus so shortcuts re-register
- **THEN** each gamepad combination still fires exactly once per press and no duplicate events accumulate

#### Scenario: Combo rebind
- **WHEN** the user changes the price-check gamepad combo from `R3 + RT` to `R3 + LT` and presses each combo
- **THEN** the new combo triggers the price check action and the old combo triggers nothing

#### Scenario: Cleared combo
- **WHEN** the user clears the gamepad combo of a shortcut entry
- **THEN** no combination is registered for it and its former buttons are no longer filtered from forwarding

#### Scenario: Device profile changed
- **WHEN** a config saved by an older version still carries a `gamepad.deviceProfile` value and shortcuts register
- **THEN** the value has no effect, the automatically selected pad is used, and the price-check combination still fires exactly once per press
