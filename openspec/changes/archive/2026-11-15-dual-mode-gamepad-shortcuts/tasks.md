# Tasks

## 1. Pure arbitration module

- [x] 1.1 Add the minimal vitest setup to `main` (devDependency `vitest`, `"test": "vitest"` script in `main/package.json`) and verify `cd main && npm i && npm run test` runs an empty suite without touching `check-types`/`lint`.
- [x] 1.2 Create `main/src/shortcuts/gamepad-forward.ts`: a pure module that (a) parses combo strings (`"R3 + X"` → modifier `R3`, action keys `["X"]`), (b) given held-button set, press-sequence map and the parsed combos, decides whether a button press is forwarded, and (c) decides whether a completed combination's action fires or is suppressed (reverse-order check). Cover with colocated `import.meta.vitest` tests: action key alone forwards; action key while modifier held does not; modifier alone forwards (maps to no intent downstream); reverse order suppresses the combo; modifier-first combo fires; repeat chord (re-press while modifier held) fires again; capture mode forwards everything; two combos sharing a modifier (`R3 + RT`, `R3 + X`) suppress both action keys while `R3` is held. Verify: `cd main && npm run test` passes and `npm run check-types` stays green (add `/// <reference types="vitest" />` to the test file if the vitest global types are needed).

## 2. Wire into Shortcuts.ts

- [x] 2.1 In `main/src/shortcuts/Shortcuts.ts`: replace the `gamepadComboButtons` rebuild (`updateHotkeys`, ~line 395) with parsed combo structures from the module; track held buttons and press sequence in the `GamepadEvent.DOWN`/`UP` handlers; replace the flat guard in `forwardGamepadButton` with the forwarding predicate (capture mode still forwards everything); in the `COMBO_DOWN`/`COMBO_UP` handlers skip the combo action (including the copy-item pin special-case) when the assembly was reverse-order. Keep the `gamepad-io` combination registration itself unchanged. Verify: `cd main && npm run check-types && npm run lint` pass, and the unit tests from 1.2 still pass against the wired state.
- [x] 2.2 Confirm the renderer needs no changes: `renderer/src/web/overlay/gamepad/` untouched, `cd renderer && npm run test` green (hint bar/intents tests unaffected).

## 3. Verification

- [x] 3.1 Full checks: `cd renderer && npm run lint && npm run check-types && npm run test` and `cd main && npm run lint && npm run check-types && npm run test` — all pass.
- [ ] 3.2 On-rig acceptance (gamepad connected, overlay active): X alone in the price check window executes the search; holding R3 and pressing X opens the item-check widget without firing the search; pressing X then R3 (reverse order) runs the search exactly once and does not open item-check; `R3 + RT` still opens the price check; re-pressing X while holding R3 re-triggers the chord; recording a combo in the settings (capture mode) still receives all buttons.
