# Spec Delta

## MODIFIED Requirements

### Requirement: Gamepad HID access documentation
The Linux setup documentation SHALL include a gamepad access section explaining that controllers are read through SDL via `/dev/input/event*`, which a graphical session normally grants through its uaccess ACL, so no per-device rule is required in a typical KDE or GNOME session. It SHALL state the symptom of missing access (the pad does nothing and the settings report it unavailable with a device-open cause), how to verify the ACL on the event device, and how to add a `uaccess` udev rule for the `input` subsystem when the session does not tag the device. It SHALL describe supported controllers as the SDL2 mapping database's coverage and list the devices tested by the project.

#### Scenario: Fresh system without HID permissions
- **WHEN** a Linux user's gamepad does nothing and the settings show it as unavailable with a device-open cause
- **THEN** the documentation's gamepad section explains how to check the event device's session ACL and how to grant access with a `uaccess` rule for the input device

#### Scenario: Supported device list
- **WHEN** a Linux user checks which controllers work before buying or configuring
- **THEN** the documentation states that SDL2's controller mapping database determines support and lists the devices tested by the project, instead of a fixed profile list
