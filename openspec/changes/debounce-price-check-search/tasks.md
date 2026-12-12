# Tasks

## 1. Debounce composable

- [ ] 1.1 Implement the debounced trigger composable (trailing call, cancel, immediate-run) in `renderer/src/web/price-check/` and cover it with unit tests in `renderer/specs/` (burst coalescing, cancel by explicit search, no re-fire on unchanged signature). Verify: renderer `npm run test` passes with the new cases

## 2. CheckedItem wiring

- [ ] 2.1 Wire the auto-search watcher in `renderer/src/web/price-check/CheckedItem.vue` through the composable (debounced trailing search; explicit re-search runs immediately and cancels the pending one). Verify in dev: scrubbing a stat slider sends exactly one trade query after the movement stops; the manual re-search sends immediately
- [ ] 2.2 Add the search-signature guard (serialized trade filters + item raw text vs. last executed search) and the `createPresets` regeneration guard. Verify in dev: unrelated reactive updates send no query; presets still appear correctly after item edits, augmentation and unidentified-resolver flows; renderer `npm run test` passes

## 3. Integration verification

- [ ] 3.1 Renderer: `npm run lint && npm run check-types && npm run test`
- [ ] 3.2 Manual smoke: full price-check flow (open, filter edits, bulk tab, gamepad search intent) behaves as before except for the debounced cadence — record results in the change notes

## Workflow follow-up

- Archive via `/opsx:archive debounce-price-check-search` (syncs deltas into master specs)
