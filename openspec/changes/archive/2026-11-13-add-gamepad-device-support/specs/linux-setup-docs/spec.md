# Spec Delta

## ADDED Requirements

### Requirement: Gamepad HID access documentation
The Linux setup documentation SHALL include a gamepad HID access section: how to grant the app (and the user session) access to the gamepad's `/dev/hidraw*` device via a udev rule or `uaccess` for the device IDs of the supported profiles (8BitDo Pro 2 `2dc8:6006`, its USB receiver `2dc8:3109`, Logitech F310/F710), and the symptom of missing permissions (the pad does nothing and the app reports it unavailable).

#### Scenario: Fresh system without HID permissions
- **WHEN** a Linux user's gamepad does nothing and the settings show it as unavailable with a permission failure
- **THEN** the documentation's gamepad section explains the udev/uaccess fix for the device, including how to find the device's own ID with standard tools

#### Scenario: Supported device list
- **WHEN** a Linux user checks which controllers work before buying or configuring
- **THEN** the documentation lists the supported device profiles and their USB IDs, and states that other controllers are not yet supported
