# app-lifecycle Specification

## Purpose
Startup resilience of the Electron main process (`main/src/main.ts`): the startup sequence composes independent subsystems (shortcuts, overlay backend bridge, local server, overlay page) and SHALL isolate their failures so a broken subsystem degrades the app instead of leaving it half-initialized.

## Requirements

### Requirement: Startup steps fail independently
The startup sequence SHALL run its steps (shortcut registration, overlay backend bridge start, local server start, overlay page load) so that a failure in one step is logged with its cause and the remaining independent steps still run; a startup failure SHALL NOT leave the app with a tray but no server, shortcuts, or overlay page without a corresponding error log entry.

#### Scenario: Shortcut creation fails
- **WHEN** shortcut registration throws during startup (for example a gamepad device error)
- **THEN** the local server still starts, the overlay page still loads, and the failure is logged with its cause

#### Scenario: Server start fails
- **WHEN** the local server cannot bind its port
- **THEN** the failure is logged with its cause, the app keeps running with the tray and shortcuts, and the overlay page load is skipped rather than crashing

### Requirement: Gamepad init degrades to keyboard shortcuts
A gamepad initialization failure (missing HID access, unsupported device) SHALL NOT abort startup: keyboard shortcuts, the local server, and the overlay keep working, gamepad combinations are unavailable, and the failure is logged with its cause.

#### Scenario: Gamepad without HID permissions
- **WHEN** the gamepad device cannot be opened at startup
- **THEN** the app continues with keyboard shortcuts functional and gamepad combinations inactive, with the failure logged

### Requirement: KWin bridge failure degrades the overlay backend
On the Wayland backend, a KWin bridge start failure (DBus or compositor errors) SHALL NOT abort the remaining startup steps: the server, shortcuts, and config handling keep working, the overlay is unavailable, and the failure is logged with its cause. The quit-time bridge cleanup SHALL still run when the bridge was started.

#### Scenario: KWin bridge start failure
- **WHEN** the KWin bridge fails to start during app startup on KDE Wayland
- **THEN** the failure is logged, the local server and shortcut handling still start, and the app does not crash or half-initialize
