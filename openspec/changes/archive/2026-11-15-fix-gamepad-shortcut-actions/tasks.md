# Tasks

## 1. Fix the shortcut-action ref binding

- [x] 1.1 In `renderer/src/web/price-check/PriceCheckWindow.vue`, add `checkedItem` to the setup return object (beside `iframeEl`), with a short comment stating that the string ref `ref="checkedItem"` resolves against the setup return object, so the name must stay returned or the gamepad shortcut actions (X search, Y browser, LB preset) silently no-op. Verify: `cd renderer && npm run check-types` passes and the returned bindings list contains `checkedItem`.

## 2. Verification

- [x] 2.1 Run the full renderer checks: `cd renderer && npm run lint && npm run check-types && npm run test` — all pass (existing colocated tests in `overlay/gamepad/` must stay green; no new unit test is added per design D2).
- [x] 2.2 Run the main checks to confirm the untouched main process still compiles: `cd main && npm run lint && npm run check-types`.
- [ ] 2.3 On-rig acceptance against the delta spec's scenarios (gamepad connected, overlay active, price check window shown with a parsed item): pressing X with no prior navigation executes the search and replaces the Search button with the results view; changing a filter to reset the search and pressing X re-runs it with the new filters; Y opens and closes the built-in trade browser; LB cycles presets. Each advertised action visibly performs what the hint bar chip says.
