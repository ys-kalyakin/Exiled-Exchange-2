# Proposal

## Why

The renderer has 94 Vue components but no UI-level tests: the existing Vitest suite covers parser, config, and trade logic only. An agent can run those tests but cannot verify that a widget renders, that a settings change reaches the host, or that an event-driven overlay flow works. This change gives the agent a repeatable, headless UI test layer it can run and debug without a display, a game window, or a real Electron host.

## What Changes

- Add Playwright Test to `renderer` and a `test:ui` script that runs headless Chromium.
- Add a UI-test host fixture that emulates the main process in the browser:
  - `GET /config` via `page.route`,
  - `GET /proxy/**` via `page.route` with existing trade fixtures,
  - WebSocket `/events` via `page.routeWebSocket`, able to emit `MAIN->*` events and capture `CLIENT->*` events.
- Add an initial UI smoke suite covering the menu, price check from an item paste, settings save, notepad/timer widgets, overlay visibility events, and gamepad navigation events.
- Run the UI suite in CI on Linux with the Playwright Chromium browser.
- Start the app under test with the existing Vite dev server; no new mock server process.

Out of scope: Electron end-to-end tests, native overlay attach/transparency/click-through, global hotkeys, clipboard, tray, updater, `<webview>` content, component tests with `@vue/test-utils`, and visual snapshot baselines.

## Capabilities

### New Capabilities

None. This change adds test tooling and CI coverage; it does not change product behavior. `.openspec.yaml` sets `skip_specs: true`.

### Modified Capabilities

None.

## Impact

- `renderer/package.json` and `renderer/package-lock.json`: add `@playwright/test` as a dev dependency and `test:ui` scripts.
- `renderer/playwright.config.ts`, `renderer/e2e/**`: new test configuration, fixtures, and specs.
- `.github/workflows/main.yml`: add a renderer UI test job.
- `.gitignore`: ignore Playwright reports and test artifacts.
- Shared with upstream: `package.json`, lockfile, and the CI workflow are upstream files. Edits are additive and localized; no existing renderer code is reformatted. Future upstream merges should only need conflict resolution in the new dependency/script entries and the workflow.
- Gamepad feature: unchanged; the suite adds event-level coverage for gamepad focus/navigation so the fork feature keeps working.
- Linux/X11: tests run in headless Chromium on Linux CI; no X11 overlay or native window behavior is exercised.
