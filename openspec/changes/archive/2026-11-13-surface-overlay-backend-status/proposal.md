# Proposal

## Why

When the overlay cannot do its job, the user sees nothing: on Wayland a KWin bridge start failure is only a log line (the P0 change keeps the app alive but silent), a KWin script error inside the compositor is invisible entirely (journal only), and a game window title that never matches leaves the loading spinner spinning forever — `MAIN->OVERLAY::overlay-attached` exists (`main/src/windowing/OverlayWindow.ts:198`) and clears the spinner on success, but no state reports *failure* or *waiting*. The result is the classic "nothing happens" report that cannot be diagnosed from what the user sees. The injection-unavailable banner (`OverlayWindow.vue`) proves the pattern works; the overlay backend has no equivalent.

## What Changes

- **Overlay status reporting**: the main process tracks an overlay backend status — `attached`, `waiting` (configured game title set, no game window attached yet), `backend-failed` (Wayland bridge failed to start; future backend errors land here) — and broadcasts it to clients as a typed IPC event whenever it changes. The existing `overlay-attached` event stays; the new status event is the richer source of truth.
- **Failure banner**: while the status is `backend-failed`, the overlay UI shows a persistent banner naming the failed component and pointing at the setup docs (same visual pattern as the injection-unavailable banner). The banner clears when the status recovers.
- **Waiting state visible, not nagging**: `waiting` is shown in the overlay's loading area (spinner plus a hint naming the current game window title setting) instead of a silent infinite spinner, and never as a modal/banner — a closed game is a normal state.
- **Settings visibility**: the settings window gains a small status line showing the current overlay status and backend kind, so users can verify state without reading logs.

Out of scope: self-check/diagnostics wizard (interactive probes), detecting KWin script runtime errors inside the compositor (package-level work in `electron-overlay-window-next`), automatic retry/backoff changes, X11-specific failure detection beyond what `OverlayController` already reports.

## Capabilities

### New Capabilities

- `overlay-diagnostics`: user-visible reporting of overlay backend and attachment state (`main/src/windowing/` + renderer overlay UI) — status event, failure banner, waiting hint.

## Impact

- Files: `main/src/windowing/OverlayWindow.ts`, `main/src/main.ts` (bridge failure feeds the status), `ipc/types.ts` (new status event), `renderer/src/web/overlay/OverlayWindow.vue` (banner + loading hint), `renderer/src/web/overlay/LoadingAnimation.vue`, settings window status line.
- **Upstream mergeability**: `OverlayWindow.ts` is shared with upstream — edits are localized (status tracking + one event emission) and additive in `ipc/types.ts`; the banner and settings line are renderer-side. Conflict risk low, behavior purely additive.
- **Gamepad feature**: unaffected.
- **Linux (X11/Wayland)**: the primary beneficiary — Wayland bridge failures become visible; the waiting hint names the title setting that most often causes "nothing happens" on all platforms.
