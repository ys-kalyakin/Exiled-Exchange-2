# Spec Delta

## ADDED Requirements

### Requirement: Deferred game focus after a gamepad back press
While the overlay is active and the back chain unpins or closes it in response to a gamepad button, the main process SHALL return focus to the game only after every gamepad button held at that moment is released. The overlay SHALL become pass-through immediately. A short safety timeout SHALL return focus if the releases are not observed, and activating the overlay again before the focus return SHALL cancel the pending focus.

#### Scenario: B closes the overlay while held
- **WHEN** the overlay is active with no closeable popover or window and the user presses B
- **THEN** the overlay becomes pass-through immediately and the game regains focus only after B is released

#### Scenario: Game does not receive the closing press
- **WHEN** the game regains focus after the deferred return
- **THEN** it did not process the B press that closed the overlay, so the in-game inventory is unchanged

#### Scenario: Close with no gamepad button held
- **WHEN** the overlay is closed by a keyboard or mouse action while no gamepad button is held
- **THEN** the game regains focus immediately

#### Scenario: Release is not observed
- **WHEN** the safety timeout expires before all held gamepad buttons are released
- **THEN** the game regains focus anyway

#### Scenario: Overlay reactivated while focus is pending
- **WHEN** the overlay is activated again before the deferred focus return
- **THEN** the pending return is canceled and the overlay keeps focus
