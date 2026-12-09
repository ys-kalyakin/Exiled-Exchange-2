# Spec Delta

## ADDED Requirements

### Requirement: Legacy gamepad device profile is ignored
A `gamepad.deviceProfile` value saved by an older app version SHALL be ignored and SHALL NOT affect gamepad behavior or the settings UI. The rest of the saved gamepad section SHALL load unchanged.

#### Scenario: Config saved with a device profile
- **WHEN** a config carrying `gamepad.deviceProfile` is loaded
- **THEN** the value is ignored, the settings page shows no profile selector, and the button intents, combos, timings and dead-zone are kept as saved

## REMOVED Requirements

### Requirement: Gamepad device profile setting
**Reason**: The gamepad-io profile model is replaced by automatic SDL2 detection; there is no profile to select.
**Migration**: The field is removed from new configs and from the settings UI. Saved values are ignored in place; no config-version bump is needed.
