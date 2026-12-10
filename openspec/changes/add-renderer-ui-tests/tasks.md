# Tasks

## 1. Playwright setup and host fixture

- [x] 1.1 Add `@playwright/test` to `renderer` dev dependencies and add `test:ui` / `test:ui:headed` scripts; verify `npm install` updates the lockfile and `npx playwright --version` succeeds.
- [x] 1.2 Add `renderer/playwright.config.ts` with headless Chromium, a `webServer` running `npm run make-index-files && npm run dev -- --port 5174 --strictPort`, and CI-safe reporters/artifacts; verify `npx playwright test --list` loads the config.
- [x] 1.3 Add `renderer/e2e/fixtures/host.ts` implementing `/config` and `/proxy/**` routes plus the typed `/events` WebSocket mock with `emit()` and captured client events; add a minimal smoke spec that loads the app and sees the menu, and verify `npm run test:ui -- --grep smoke` passes.
- [x] 1.4 Add the item text and trade-response fixtures needed by the UI specs, reusing `renderer/specs/Parser/items.ts` and `docs/fetchResponses.json` where they fit; verify the fixture module imports and type-checks.

## 2. UI flow coverage

- [x] 2.1 Add a price-check spec that pastes a rare item into the menu textarea, asserts the parsed item and filter UI, and mocks the trade endpoints with existing fixtures; verify the spec passes with `npm run test:ui -- --grep "price check"`.
- [x] 2.2 Add a settings spec that opens Settings from the menu, changes a visible setting, and asserts the emitted `CLIENT->MAIN::update-host-config` / `save-config` payload; verify the spec passes.
- [x] 2.3 Add widget specs for notepad and timer creation/toggling through the menu; verify the created widget is visible and persists its config state in the emitted save payload.
- [x] 2.4 Add an overlay visibility spec using an Electron user agent and `MAIN->OVERLAY::focus-change` events to assert hide-on-blur/show-on-focus behavior; verify the spec passes.
- [x] 2.5 Add a gamepad navigation spec emitting `MAIN->CLIENT::gamepad-input` events to move focus and trigger the B-button back chain; verify the focus target changes and the topmost widget closes, keeping the fork gamepad behavior covered.

## 3. CI, ignore rules, and developer docs

- [x] 3.1 Add Playwright output paths (`test-results/`, `playwright-report/`, `blob-report/`) to the renderer ignore rules; verify a local UI run leaves `git status` clean.
- [x] 3.2 Add a renderer UI test job to `.github/workflows/main.yml` that installs Chromium with `npx playwright install --with-deps chromium` and runs `npm run test:ui`; verify the workflow YAML parses and the same command passes locally.
- [x] 3.3 Document the UI test command and its browser-mode/mock-host limits in `DEVELOPING.md`; verify the documented command runs as written.

## 4. Integration verification

- [x] 4.1 Run `cd renderer && npm run lint && npm run check-types && npm run test -- --run && npm run test:ui` and verify all four pass.
- [x] 4.2 Run `cd main && npm run lint && npm run check-types` and verify both pass.
- [ ] 4.3 Run `pre-commit run --all-files` and verify it passes with the new files.
  - Blocked: the hook rewrites pre-existing unformatted files outside this change
    (`main/src/AppUpdater.ts`, `main/src/main.ts`, `main/src/shortcuts/Shortcuts.ts`,
    `main/src/shortcuts/gamepad-node-adapter.ts`, `renderer/src/web/Config.ts`, and an
    archived `tasks.md`). Those changes were reverted. The hooks pass on this change's
    files; the remaining failure is pre-existing repository drift.

## Workflow follow-up

- Sync the change into the main specs if the team decides test tooling should be spec'd; the change currently sets `skip_specs: true`.
- Archive the change after review and verification.
