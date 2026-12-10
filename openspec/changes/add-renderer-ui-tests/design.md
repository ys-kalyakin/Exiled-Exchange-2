# Design

## Context

See `proposal.md` for motivation. The renderer is a plain Vue application: it is served either by Vite or by the main process HTTP server, and it reaches the host only through `renderer/src/web/background/IPC.ts` (`GET /config`, WebSocket `/events`, `GET /proxy/*`). `Host.isElectron` is derived from the user agent, so a normal Chromium page can run the complete renderer.

The existing Vitest setup is intentionally logic-only: `renderer/vitest.config.ts` has no Vue plugin and no DOM environment. CI currently runs renderer lint and build only.

## Goals / Non-Goals

**Goals:**

- A headless UI suite an agent can run, read failures from, and iterate on without a display server, game window, or Electron.
- Real Vue components, real CSS/Tailwind, real host event flow.
- Per-test isolation: each test controls its config and host events.
- Desktop Linux CI execution with no Xvfb.

**Non-Goals:**

- Native Electron behavior: overlay attach, transparency, click-through, global hotkeys, clipboard, tray, updater, `<webview>`.
- A component-test framework (`@vue/test-utils`) or a Storybook.
- Visual snapshot baselines in the first iteration.
- Changes to product code or the host protocol.

## Decisions

### Playwright Test in Chromium instead of component tests

Playwright drives the real app, so it covers template branches, Tailwind layout, i18n, and event wiring without mounting 94 components or building an i18n/Host test harness. Component tests remain an option later for combinatorial logic that is awkward at the app level. Electron E2E was rejected for the first layer: it needs Xvfb, a compositor, and an attachable game window, and is too slow/flaky for an agent loop.

### Emulate the host inside Playwright, with no mock server

Playwright can intercept both HTTP (`page.route`) and WebSocket (`page.routeWebSocket`) before navigation. The fixture:

- fulfills `/config` with `{ contents: null, version: "test", updater: { state: "initial" } }`, letting the app build its normal default config;
- fulfills `/proxy/**` from checked-in fixtures when a test exercises trade data;
- acts as the server side of `/events`: `emit()` sends `MAIN->*` messages to the page, and received `CLIENT->*` messages are collected for assertions.

This removes a separate server process and gives each test a clean host. A dedicated mock server was considered and rejected because it duplicates Playwright's built-in interception and needs its own lifecycle.

### Boot with the Vite dev server

`playwright.config.ts` uses a `webServer` entry that runs `npm run make-index-files` and then `npm run dev -- --port 5174 --strictPort`. Starting from source keeps the loop fast and avoids a production rebuild before every run. A production-build smoke test can be added later if Vite/rollup differences become relevant.

### Browser mode by default, Electron user agent only for overlay tests

Without a user-agent override, `Host.isElectron` is false: the menu is active and most widget flows work directly. Tests that need `MAIN->OVERLAY::*` events (focus/blur visibility) create a context with `Electron` in the user agent, which flips the same code path the packaged app uses. This keeps most tests simple while still covering overlay behavior.

### Typed event helper

The host fixture imports `IpcEvent` and `IpcEventPayload` from `ipc/types.ts` as types. `emit()` and the captured-event helper are typed by event name, so an event rename or payload change fails `check-types` instead of silently passing a UI test.

## Risks / Trade-offs

- `routeWebSocket` with Sockette reconnect behavior → the fixture keeps the route handler alive and does not close the mocked socket; a reconnect test will verify the first iteration.
- First page load parses the checked-in 25 MB data set → set a generous navigation timeout and reuse the Vite server across tests.
- Animations can make clicks flaky → prefer role/text locators and rely on Playwright auto-waiting; disable animations only if a specific test proves flaky.
- Visual regressions are only caught if someone looks at a screenshot → failure screenshots are kept, but automated visual baselines are deferred.
- The mocked host can drift from the real main process → event types are checked at compile time; main-process behavior remains covered by its own tests/manual smoke.
- Playwright adds a browser download and a CI step → pinned version in the lockfile, installed only in the new CI job.

## Migration Plan

1. Add the dependency, config, fixture, and initial specs.
2. Run `npm run test:ui` locally; fix flakiness before enabling CI.
3. Add the CI job after the suite is stable.
4. Rollback is a revert: the change adds no runtime code, so removing it cannot affect users.

## Open Questions

None blocking. Component tests and visual baselines can be evaluated after the first suite is in use.
