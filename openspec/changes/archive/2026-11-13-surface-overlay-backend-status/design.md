# Design

## Context

The renderer already learns about success: `MAIN->OVERLAY::overlay-attached` (`main/src/windowing/OverlayWindow.ts:198`, consumed by `LoadingAnimation.vue`) fires on attach and on the admin-rights branch an error dialog appears. Failure and waiting are unreported. Wayland bridge start happens in `main.ts` (guarded by the P0 change, failures logged only). The banner pattern to follow exists in `OverlayWindow.vue` (`injection-availability` → red banner). The package exports `detectBackend()` / `OverlayBackendKind` for the backend kind.

## Goals / Non-Goals

**Goals:**
- One typed status event covering attached / waiting / backend-failed, emitted on transitions.
- Failure visible as a banner; waiting visible as a loading hint; both non-intrusive.

**Non-Goals:**
- Detecting KWin script runtime errors inside the compositor (package work), attach retry/backoff changes, a diagnostics wizard, X11-specific failure probing beyond existing `OverlayController` behavior.

## Decisions

1. **A small status tracker composed from existing signals.** `main/src/windowing` gains a tracker fed by three sources: the bridge start outcome (main.ts, Wayland only), the attach handler (OverlayWindow — `attached` on the existing attach callback), and the game-title/attach state (a non-empty configured title without an attach → `waiting`). The tracker emits `MAIN->CLIENT::overlay-status` with `{ state, backend, detail? }` only on transitions. Alternative — extending the existing `overlay-attached` event with a payload — rejected: that event's no-payload semantics are consumed by upstream-shared code; a new additive event is merge-safe.
2. **`waiting` derivation is title-based, not window-scan-based.** `waiting` = a non-empty window title has been applied via `updateOpts` and no attach has fired since. No new window enumeration; on all platforms the package already retries by title. This keeps the state cheap and avoids claiming detection we do not have (e.g. "game running but title mismatch" is reported as waiting-with-title, which the hint turns into an actionable check).
3. **Renderer surfaces follow existing patterns.** `backend-failed` → red banner in `OverlayWindow.vue` next to the injection banner (i18n keys, English first via crowdin flow). `waiting` → `LoadingAnimation.vue` gains a hint line naming the configured title (it already listens for attach events; add the status listener). Settings window gets a one-line status footer (state + backend kind) fed by the same event.
4. **`backend-failed` initial scope is the Wayland bridge.** On Windows/X11 the package owns attach retries and the admin-rights case already has a dialog; inventing additional failure states there would be speculative. The event's `detail` field carries the bridge failure message from the P0-guarded start.

## Risks / Trade-offs

- [Status flapping from noisy game-window signals] → Emit only on state transitions; attach/waiting transitions are naturally low-frequency.
- [Waiting hint shown when the user simply renamed the game window] → The hint names the configured title, which is exactly the fix path; no modal.
- [`LoadingAnimation.vue` handles a second event type] → Small, additive; component is fork-maintained.

## Migration Plan

Purely additive events/UI; no config change. Rollback is a plain revert.

## Open Questions

None material. Banner copy is settled during apply following the injection banner's i18n conventions.
