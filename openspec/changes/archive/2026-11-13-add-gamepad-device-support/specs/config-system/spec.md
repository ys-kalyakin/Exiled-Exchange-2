# Spec Delta

## ADDED Requirements

### Requirement: Gamepad device profile setting
The gamepad config section SHALL carry a device profile field naming the gamepad-io profile used for the `Gamepad` instance, defaulting to the 8BitDo Pro 2 profile. Loading a config saved before this field existed SHALL fill it with the default, keeping every other gamepad setting unchanged.

#### Scenario: Fresh config
- **WHEN** the app starts without a saved config
- **THEN** the gamepad section carries the 8BitDo Pro 2 profile as the device profile

#### Scenario: Config from an older version
- **WHEN** a saved config predates the device profile field
- **THEN** the field is filled with the 8BitDo Pro 2 default while the rest of the gamepad section is kept as saved
