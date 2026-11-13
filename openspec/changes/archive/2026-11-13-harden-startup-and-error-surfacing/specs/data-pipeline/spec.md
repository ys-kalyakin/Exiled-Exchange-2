# Spec Delta

## ADDED Requirements

### Requirement: Dataset validation surfacing
When the renderer loads the shipped datasets, it SHALL validate the delayed stat references against the loaded stats dataset; mismatches SHALL be reported through the host log and a user-visible notice instead of only the browser console, so a broken dataset release is diagnosable by users and maintainers.

#### Scenario: Shipped stats dataset is missing references
- **WHEN** the app loads a dataset build whose stats lack one of the delayed stat references
- **THEN** the user sees a visible notice that dataset validation failed, and the missing references are written to the host log
