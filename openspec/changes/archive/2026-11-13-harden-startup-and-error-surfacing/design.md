# Design

## Context

See proposal.md — Why. The startup sequence lives in one unguarded async `setTimeout` callback (`main/src/main.ts:123-209`): `Shortcuts.create` → KWin bridge start → server start → overlay page load are sequential awaits, so any throw lands in the generic `unhandledRejection` handler and the app stays half-initialized. `Shortcuts.updateHookState` (`main/src/shortcuts/Shortcuts.ts:193-211`) starts the lazy native hook only for `stashScroll || logKeys`, while `OverlayVisibility` (`main/src/windowing/OverlayVisibility.ts:15-38`) depends on that hook unconditionally. The renderer config migration (`renderer/src/web/Config.ts:243+`) uses `find(...)!` assertions per rung. `AppUpdater` discards error objects (`AppUpdater.ts:60-62`). The local server serves `path.join(__dirname, req.url)` (`server.ts:45`) and uploads do the same (`file-uploads.ts:13-15`). Wayland facts verified: the hook is managed only off-Wayland (`Shortcuts.ts:168`), the supported-flag pattern exists (`stashScrollSupported: !isWaylandBackend()`, `Shortcuts.ts:308`), and the host log is broadcast to the overlay log widget as `MAIN->CLIENT::log-entry` (`server.ts:114`).

Constraints from project context: files shared with upstream stay mergeable (localized edits, upstream formatting); gamepad feature must keep working; Windows first, Linux (X11 + KDE Wayland) second.

## Goals / Non-Goals

**Goals:**
- Every P0 failure mode either cannot happen (guards), is visible (log + user-facing state), or degrades cleanly (feature off, rest of app alive).
- No new persistent config format (no new `configVersion` rung required).

**Non-Goals:**
- Startup orchestration rewrite (no job scheduler/DI; a small step-guard helper is enough).
- Fixing the 1 s Linux startup delay, FileWriter/GameLogWatcher IO, Logger history cap, gamepad device selection, on-screen keyboard.
- Full runtime schema validation of WebSocket frames (only JSON-parse guarding).

## Decisions

1. **Startup step guard helper** (`main/src/main.ts`). A local `startupStep(name, fn)` wrapper: try/catch, log `error [startup] <name>: <cause>` via Logger, continue with the next step. Steps keep the current order and data flow; `overlay.loadAppPage(port)` stays dependent on the server result (skipped when the server failed). Alternative considered — restructuring into a state machine with recovery — rejected as disproportionate; the helper keeps the diff small and mergeable.

2. **Gamepad init isolation** (`Shortcuts.ts`). Wrap `gamepad.start()` in try/catch inside `Shortcuts.create`; on failure set a `gamepadAvailable = false` flag, log the cause, and skip combo registration and button/axis forwarding when false. Keyboard shortcuts are unaffected because keyboard registration is separate. Alternative — lazy gamepad start on first registration — rejected: it would change when the HID device is opened and complicate the forwarding loop.

3. **KWin bridge isolation** (`main.ts`). Wrap `await kwinBridge.start()` in try/catch; on failure log and skip `onShortcut` wiring and the quit-time cleanup for this bridge. Later `updateConfig` calls from the host-config handler must be guarded with a `started` flag so a dead bridge does not throw on every config save.

4. **Server route hardening** (`server.ts`, `file-uploads.ts`). For each file route: decode the URL path (`decodeURIComponent`), `path.normalize`, join against the route root, and verify the resolved absolute path stays inside the root (`path.resolve` + prefix check) — otherwise respond 404 and destroy the request. Attach an error handler to each `createReadStream` (missing file → 404, no hanging response, no unhandled ENOENT). Alternatives considered — switching to express/serve-static, or a schema-validation library for WS frames — rejected: dependency weight and upstream merge surface for a route count of two. `sendEventTo("last-active")` drops the send (with a log line) when no client is connected or the socket is closed; the WS `message` handler wraps `JSON.parse` in try/catch and logs malformed frames.

5. **Config migration robustness** (`Config.ts`). Two layers: (a) each widget-targeted rung looks up its widget without `!` and skips the widget-specific part when the widget is absent (root-level field migrations stay unconditional); (b) the `upgradeConfig` call site is wrapped in try/catch — on throw, log the incident and fall back to `defaultConfig()`. The existing `config-migration.test.ts` gains missing-widget and malformed-config cases. Trade-off accepted: a config so broken that migration throws loses the user's layout — previously it lost the whole overlay boot.

6. **Updater diagnostics and install guard** (`AppUpdater.ts`, `ipc/types.ts`). Add an optional `message` to the `error` variant of the `UpdateInfo` union (additive, mergeable); pass the Logger into `AppUpdater` (it is constructed before the updater in `main.ts`) and log every `autoUpdater` error. The renderer settings update section displays `message` next to the error state. `update-and-restart` checks `this.info.state === "update-downloaded"` before `quitAndInstall`, otherwise logs and ignores. Alternative — surfacing errors only in the log — rejected: the settings UI already renders updater states, so the message belongs there.

7. **Alt-hide as an unconditional hook consumer** (`Shortcuts.ts`, `OverlayVisibility.ts`). `updateHookState` counts Alt-hide visibility as a consumer: on hook-capable backends the hook is needed whenever the overlay exists (i.e. effectively always, matching upstream behavior), while the lazy start/stop machinery and the Wayland gate (`!isWaylandBackend()`, `Shortcuts.ts:168`) stay untouched for future consumers. Extend the supported-flags report (`Shortcuts.ts:308` pattern) with an Alt-hide supported flag and surface it in the hotkeys settings next to the existing stash-scroll notice. Alternative — adding a settings toggle for Alt-hide — rejected for this change: a new persistent setting plus i18n is out of P0 scope; the unconditional consumer restores upstream behavior with zero config surface.

8. **Dataset validation surfacing** (`assets/data/index.ts`). Keep validation non-fatal (one missing stat must not brick data loading — restoring the throw would reintroduce boot failures on partial datasets), but make it visible: the renderer shows the existing banner pattern (like `injection-availability` in `OverlayWindow.vue`) when delayed stat validation fails, and writes the missing references to the host log through a new typed `CLIENT->MAIN::client-log` event (payload `{ level, message }`) appended by the host to its Logger, so the detail lands in the overlay log widget and in copied logs. Alternative — renderer-only banner with the stat list inline — rejected: the host log is what users attach to bug reports.

## Risks / Trade-offs

- [Migration fallback discards a broken config's layout] → Only reachable where the app previously failed to boot entirely; the incident is logged with the throw's cause.
- [Always-on hook off-Wayland restores upstream crash exposure (layout-DLL/Dvorak driver)] → Start is already guarded and logged (`Shortcuts.ts:197-210`); behavior equals the upstream the fork merges with; Wayland keeps the no-hook gate.
- [Dead KWin bridge throwing on later `updateConfig`] → `started` flag guards every post-start call.
- [Path check bypass via encoding tricks] → Decode before normalize, prefix-check the resolved path; traversal scenarios are part of the task verification.
- [Upstream merge friction in shared files] → Edits are localized and upstream-formatted; the only contract change (`UpdateInfo.error.message`) is additive.

## Migration Plan

No config format change; behavior changes apply on first run after update. Rollback is a plain revert.

## Open Questions

None material. The dataset banner's exact copy and dismissal behavior follow the existing injection banner conventions and are settled during apply.
