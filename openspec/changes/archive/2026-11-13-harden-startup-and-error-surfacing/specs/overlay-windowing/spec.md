# Spec Delta

## ADDED Requirements

### Requirement: Alt-hold overlay hiding
While the native input hook runs, holding Alt SHALL hide the overlay after a short delay, and releasing Alt (or moving the mouse without Alt held) SHALL show it again, independently of the hide-on-focus-blur setting.

#### Scenario: Alt held in game
- **WHEN** the user holds Alt while the overlay is visible
- **THEN** the overlay hides after a short delay and reappears when Alt is released
