# Spec Delta

## MODIFIED Requirements

### Requirement: Gamepad combination registration
For entries with `gamepadCombo` the class SHALL register the combination on a single `gamepad-io` Gamepad instance created from the user-selected device profile (the `gamepad-device` capability), defaulting to `gamepadConfigs.eightBitDoPro2`. Gamepad event subscriptions SHALL be created once for the lifetime of the class, and re-registration when shortcuts re-register SHALL be idempotent: no duplicate event listeners and no failures when a combination is already registered. The `gamepadCombo` of an entry SHALL come from the renderer configuration (the widget config owning the entry) instead of being hardcoded. When shortcuts re-register, combinations no longer present in the current actions SHALL be unregistered. Changing the device profile in the settings SHALL re-create the `Gamepad` instance from the new profile and re-register the current combinations on it.

#### Scenario: Game focus cycles
- **WHEN** the game window loses and regains focus so shortcuts re-register
- **THEN** each gamepad combination still fires exactly once per press and no duplicate listeners accumulate

#### Scenario: Combo rebind
- **WHEN** the user changes the price-check gamepad combo from `R3 + RT` to `R3 + LT` and presses each combo
- **THEN** the new combo triggers the price check action and the old combo triggers nothing

#### Scenario: Cleared combo
- **WHEN** the user clears the gamepad combo of a shortcut entry
- **THEN** no combination is registered for it and its former buttons are no longer filtered from forwarding

#### Scenario: Device profile changed
- **WHEN** the user switches the device profile from 8BitDo Pro 2 to Logitech F310 in the settings
- **THEN** the `Gamepad` instance is re-created from the Logitech profile, the price-check combination still fires exactly once per press, and no duplicate listeners accumulate
