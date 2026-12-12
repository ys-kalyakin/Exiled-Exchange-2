# Spec Delta

## MODIFIED Requirements

### Requirement: Shortcut button actions
The navigation layer SHALL support shortcut action intents besides movement, activation and back. The default assignments SHALL be: X executes the price check Search, Y toggles the trade browser, LB switches to the next price-check preset (wrapping around), and RB jumps to the first row of the next filter section (wrapping around). Action intents SHALL be delivered to the topmost navigable window regardless of whether navigation focus is engaged. A shortcut button SHALL perform its advertised action in every state in which the hint bar shows it and the equivalent mouse control is available — the actions must not depend on unrelated UI state such as component reference bindings.

#### Scenario: X executes Search
- **WHEN** the price check window is shown with a parsed item and the user presses X without having navigated first
- **THEN** the search executes exactly as if the Search button were clicked

#### Scenario: X executes Search after the search was reset
- **WHEN** the search has been reset to the Search-button state (for example after changing filters or a fresh item of the same type is shown) and the user presses X
- **THEN** the search executes with the current filters, replacing the Search button with the results view, without any mouse use

#### Scenario: Y toggles the trade browser
- **WHEN** the price check window is shown and the user presses Y twice
- **THEN** the built-in trade browser opens on the first press and closes on the second

#### Scenario: LB switches the preset
- **WHEN** the parsed item has more than one filter preset and the user presses LB repeatedly
- **THEN** each press activates the next preset, wrapping around to the first

#### Scenario: RB jumps a filter section
- **WHEN** the item has several filter sections and the user presses RB
- **THEN** focus (or the view) lands on the first row of the next filter section, wrapping around after the last

#### Scenario: Button mapped to none
- **WHEN** a button is assigned none in the configuration and the user presses it while the overlay is active
- **THEN** no intent is produced and nothing happens
