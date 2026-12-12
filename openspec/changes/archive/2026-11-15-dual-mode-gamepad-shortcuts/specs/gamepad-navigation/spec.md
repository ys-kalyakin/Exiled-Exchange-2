# Spec Delta

## MODIFIED Requirements

### Requirement: Gamepad event forwarding while overlay is active
While the overlay is in the interactive (active) state, main SHALL forward gamepad button press and release events to connected clients as a `MAIN->CLIENT::gamepad-input` event carrying the raw button name and the phase (`down` or `up`). While the overlay is not active, no button events SHALL be forwarded. Registered shortcut combinations ("modifier + action key", the modifier being the first listed button) SHALL NOT block their action keys from being forwarded: an action key SHALL be forwarded while its modifier is not held, and SHALL NOT be forwarded while its modifier is held (the combination is being assembled). A combination's action SHALL fire only when the assembly was modifier-first; if an action key was pressed before its modifier, the single-press delivery has already happened and the combination action SHALL be suppressed for that assembly. During gamepad capture mode all buttons SHALL be forwarded regardless (see the shortcut-hotkeys specification).

#### Scenario: D-pad press with active overlay
- **WHEN** the overlay is active and the user presses the d-pad down button
- **THEN** clients receive a gamepad-input event with button `DPAD_DOWN` and phase `down`, and later an event with phase `up`

#### Scenario: Passive overlay
- **WHEN** the overlay is in pass-through state and the user presses any non-combo gamepad button
- **THEN** no gamepad-input event is emitted

#### Scenario: Action key pressed alone
- **WHEN** the overlay is active and the user presses the action key of a registered combination (for example `X` of `R3 + X`) while its modifier is not held
- **THEN** the press and release are forwarded as gamepad-input events, so the button's overlay shortcut (search) executes

#### Scenario: Action key pressed while its modifier is held
- **WHEN** the user holds the modifier (`R3`) and then presses the action key (`X`) of a registered combination
- **THEN** the action key's press is not forwarded, and the combination fires (for example the item-check widget opens)

#### Scenario: Reverse-order assembly suppresses the combination
- **WHEN** the user presses the action key (`X`) first and then the modifier (`R3`) so the combination assembles in reverse order
- **THEN** the action key's single-press delivery was already forwarded and the combination's action is suppressed, so exactly one action results

#### Scenario: Combination assembled modifier-first still fires after reverse-order test
- **WHEN** the modifier is held and the action key is pressed again after a released chord
- **THEN** the combination fires again (repeat chords keep working)

#### Scenario: Combo participant button
- **WHEN** the user presses a button that is part of a registered gamepad combination (for example `RT` of `R3 + RT`)
- **THEN** the button is forwarded when its modifier is not held (it keeps its overlay shortcut role), and is not forwarded while the modifier is held (the chord is being assembled and will fire)

#### Scenario: Combo participant during capture mode
- **WHEN** gamepad capture mode is enabled (settings window shown) and the user presses any button that participates in a combination
- **THEN** the press and release are forwarded as gamepad-input events despite participating in a combination
