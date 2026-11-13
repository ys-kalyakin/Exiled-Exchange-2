# Spec Delta

## ADDED Requirements

### Requirement: Native input hook lifecycle
The native input hook (uIOhook in `main/src/shortcuts/Shortcuts.ts`) SHALL be started when any of its consumers is enabled: stash scrolling, key logging, or the overlay's Alt-hold visibility. A hook start failure SHALL be logged and SHALL NOT crash the app. On the Wayland backend, where the hook cannot capture global input, hook-dependent features SHALL be reported as unsupported (following the stash-scroll supported flag pattern) rather than silently absent.

#### Scenario: Only Alt-hide remains enabled
- **WHEN** stash scrolling and key logging are both disabled in settings
- **THEN** the hook still runs and Alt-hold overlay hiding works

#### Scenario: Hook start failure
- **WHEN** the native hook fails to start
- **THEN** the error is logged, the app keeps running, and only the hook-dependent features are non-functional

#### Scenario: Backend without global input capture
- **WHEN** the app runs on the Wayland backend
- **THEN** hook-dependent features (stash scroll, Alt-hide visibility) are reported as unsupported instead of silently not working
