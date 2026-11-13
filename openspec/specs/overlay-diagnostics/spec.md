# overlay-diagnostics Specification

## Purpose
User-visible reporting of the overlay backend and attachment state (`main/src/windowing/` + renderer overlay UI): the app tells the user whether the overlay is attached, waiting for the game window, or failed, so a broken setup is diagnosable from the UI instead of an eternal spinner.

## Requirements

### Requirement: Overlay status reporting
The main process SHALL track an overlay status — `attached` (overlay bound to the game window), `waiting` (a game window title is configured but no game window is attached), and `backend-failed` (the overlay backend could not start, e.g. the Wayland KWin bridge) — and SHALL broadcast it to clients as a typed IPC event whenever it changes. The existing attach notification SHALL keep its behavior.

#### Scenario: Overlay attaches
- **WHEN** the overlay window attaches to the game window
- **THEN** clients receive the status `attached`

#### Scenario: Game window not present
- **WHEN** the configured game window title matches no window
- **THEN** clients receive the status `waiting`

#### Scenario: Wayland bridge fails to start
- **WHEN** the KWin bridge start fails on the Wayland backend
- **THEN** clients receive the status `backend-failed` with the failed component named

### Requirement: Failure banner
While the overlay status is `backend-failed`, the overlay UI SHALL show a persistent banner naming the failed component and pointing at the setup documentation, following the injection-unavailable banner pattern; the banner SHALL disappear when the status recovers.

#### Scenario: Bridge failure is visible
- **WHEN** the status is `backend-failed` due to a KWin bridge failure
- **THEN** the overlay UI shows a banner naming the bridge failure and referencing the setup docs

#### Scenario: Recovery clears the banner
- **WHEN** the status changes from `backend-failed` to any other state
- **THEN** the banner is no longer shown

### Requirement: Waiting state hint without nagging
While the status is `waiting`, the overlay's loading area SHALL indicate that the app is waiting for the game window and name the game window title currently configured; the waiting state SHALL NOT be shown as a banner or modal, since a closed game is a normal state.

#### Scenario: Spinner explains itself
- **WHEN** the overlay UI is in its loading state and the status is `waiting`
- **THEN** the loading area shows a hint naming the configured game window title instead of a bare spinner

#### Scenario: Closed game does not nag
- **WHEN** the game is closed and the status is `waiting`
- **THEN** no banner or modal is shown anywhere in the UI

### Requirement: Settings status line
The settings window SHALL show the current overlay status and the overlay backend kind, so the user can verify the state without reading logs.

#### Scenario: User checks overlay state
- **WHEN** the user opens the settings while the overlay is waiting for the game window
- **THEN** the status line shows the waiting state and the active backend kind (Windows, X11, or Wayland KWin)
