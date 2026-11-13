# Spec Delta

## ADDED Requirements

### Requirement: Migration robustness
`upgradeConfig` (renderer/src/web/Config.ts) SHALL NOT throw on configs saved by older versions or edited by hand: each migration step SHALL apply only when its target widget or field is present, and if migration still fails the app SHALL fall back to a fresh default config, with the incident logged, instead of failing to boot the overlay.

#### Scenario: Widget type missing from an old config
- **WHEN** a migration step targets a widget type absent from the saved config
- **THEN** the step is skipped and the rest of the config migrates normally

#### Scenario: Migration failure fallback
- **WHEN** config migration throws on a malformed config
- **THEN** the app boots with the default configuration and the incident is logged, instead of the overlay failing to load
