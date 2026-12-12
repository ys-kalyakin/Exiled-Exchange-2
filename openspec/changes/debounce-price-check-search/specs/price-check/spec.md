# Spec Delta

## ADDED Requirements

### Requirement: Debounced live re-search
Automatic re-searches triggered by trade-filter changes in an opened price check SHALL be debounced: rapid successive filter changes (for example scrubbing a stat-roll slider) SHALL coalesce into at most one trade query issued shortly after the last change, instead of one query per change. An explicit re-search action SHALL run immediately. Unchanged filters and item SHALL NOT re-trigger a search.

#### Scenario: Slider scrubbing
- **WHEN** the user rapidly moves a stat-roll slider through several values
- **THEN** exactly one trade query is sent after the movement stops, and the result list updates from that query

#### Scenario: Explicit re-search stays immediate
- **WHEN** the user triggers the manual re-search action
- **THEN** the trade query is sent immediately, without waiting for the debounce window

#### Scenario: Unrelated updates do not re-search
- **WHEN** reactive state the watcher observes changes without the serialized trade filters or the item changing
- **THEN** no trade query is sent
