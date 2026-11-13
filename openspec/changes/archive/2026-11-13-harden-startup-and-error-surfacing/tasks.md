# Tasks

## 1. IPC contract additions

- [x] 1.1 Add optional `message` to the `error` variant of `UpdateInfo` and a typed `CLIENT->MAIN::client-log` event (`{ level, message }`) in `ipc/types.ts`; verify both packages pass `npm run check-types`

## 2. Local server hardening (host-ipc)

- [x] 2.1 Harden the static file route in `main/src/server.ts`: decode the URL path, normalize, resolve against the assets root and 404 when it escapes the root; attach an error handler to `createReadStream` (missing file → 404). Verify with `main` running in dev: `curl http://127.0.0.1:<port>/../package.json` and an encoded `..%2f` variant return 404 while a normal asset loads
- [x] 2.2 Harden `/uploads` GET in `main/src/host-files/file-uploads.ts` with the same root check and stream error handler. Verify: `curl /uploads/missing.png` → 404 without hanging; `curl /uploads/../config.json` → 404
- [x] 2.3 Drop `last-active` sends when no client is connected or the socket is closed (log line), and guard `JSON.parse` of WS frames (drop + log malformed). Verify: trigger an `item-text` send before any overlay client connects — no crash, log line; send a malformed WS frame — the connection stays usable

## 3. Startup step isolation (app-lifecycle)

- [x] 3.1 Add a `startupStep(name, fn)` guard in `main/src/main.ts` wrapping shortcut creation, KWin bridge start, server start and `loadAppPage`; a failed step logs `error [startup] <name>: <cause>` and the remaining steps run. Verify in dev with one step forced to throw: tray + remaining subsystems alive, error line in the log; then `main` `npm run lint && npm run check-types`
- [x] 3.2 Isolate gamepad init in `Shortcuts.create` (`main/src/shortcuts/Shortcuts.ts`): wrap `gamepad.start()` in try/catch, set `gamepadAvailable = false` on failure and skip combo registration and button/axis forwarding when false. Verify: with the device unavailable, keyboard price-check still fires, gamepad combos are inert, and the failure is logged
- [x] 3.3 Guard `await kwinBridge.start()` in `main/src/main.ts` with try/catch: on failure log, skip `onShortcut` wiring and quit cleanup, and gate later `updateConfig` calls with a `started` flag. Verify on a KDE Wayland session (or with the bridge start forced to fail): server + shortcuts + config saves work, the failure is logged, no throw on config save

## 4. Updater diagnostics and install guard (app-update)

- [x] 4.1 Pass the Logger into `AppUpdater`, log every updater error with its message, and include the message in the `error` state. Verify in dev with the feed pointed at an unreachable URL: `error` state carries the message and the log line is written
- [x] 4.2 Show the failure message next to the error state in the renderer settings update section. Verify in dev with the same forced failure: the settings UI shows the message
- [x] 4.3 Guard `update-and-restart`: quit-and-install only when the state is `update-downloaded`, otherwise log and ignore. Verify: dispatch the user-action before any download — the app does not quit and the log records the ignored request

## 5. Alt-hide hook lifecycle (shortcut-hotkeys, overlay-windowing)

- [x] 5.1 Count Alt-hide visibility as a native-hook consumer in `Shortcuts.updateHookState` (hook needed on hook-capable backends regardless of `stashScroll`/`logKeys`; Wayland gate untouched). Verify: disable stash scrolling and key logging, hold Alt in game — the overlay hides and reappears on release
- [x] 5.2 Add an Alt-hide supported flag to the supported-flags report (`!isWaylandBackend()`, `Shortcuts.ts:308` pattern) and surface it in the hotkeys settings next to the stash-scroll notice. Verify: renderer `npm run check-types`; on Wayland the notice reports Alt-hide unsupported

## 6. Config migration robustness (config-system)

- [x] 6.1 Replace the `.find(...)!` assertions in `upgradeConfig` (`renderer/src/web/Config.ts`) with guarded lookups that skip the widget-targeted part of a rung when the widget is absent. Verify: renderer `npm run test` — existing config-migration tests pass unchanged
- [x] 6.2 Wrap the `upgradeConfig` call site in try/catch with a logged fallback to `defaultConfig()`; extend `renderer/specs/web/config-migration.test.ts` with a missing-widget case and a malformed-config case asserting defaults are produced. Verify: renderer `npm run test` passes with the new cases

## 7. Dataset validation surfacing (data-pipeline)

- [x] 7.1 Handle `CLIENT->MAIN::client-log` in the host by appending `{ level, message }` to the Logger. Verify: sending the event from the renderer lands the line in the overlay log widget and host log
- [x] 7.2 In `renderer/src/assets/data/index.ts`, on delayed stat validation failure send the missing references via `client-log` and raise a visible banner state rendered like the injection-availability banner in `OverlayWindow.vue`. Verify in dev with one stat ref temporarily corrupted: the banner shows and the missing refs appear in the host log; restore the data afterwards

## 8. Integration verification

- [x] 8.1 Renderer: `npm run lint && npm run check-types && npm run test`
- [x] 8.2 Main: `npm run lint && npm run check-types`
- [ ] 8.3 Manual smoke (Windows or X11, plus KDE Wayland if available): app starts, price check works, a gamepad combo fires, Alt-hide toggles visibility, updater section renders without a stale error — record results in the change notes

## Workflow follow-up

- Archive via `/opsx:archive harden-startup-and-error-surfacing` (syncs deltas into master specs)
- Consider upstreaming the startup guard, path hardening and updater diagnostics as a PR to Kvan7/Exiled-Exchange-2 (fixes upstream would plausibly accept)
