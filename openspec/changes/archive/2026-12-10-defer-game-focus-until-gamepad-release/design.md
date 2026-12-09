# Design

## Context

See `proposal.md` for motivation. The relevant current behavior:

- `OverlayWindow` (`main/src/windowing/OverlayWindow.ts`) subscribes to `OVERLAY->MAIN::focus-game` and calls `assertGameActive`, which immediately sets `isInteractable = false`, `poeWindow.isActive = true`, and calls `OverlayController.focusTarget()`.
- `Shortcuts` (`main/src/shortcuts/Shortcuts.ts`) owns the gamepad adapter callbacks and already tracks held buttons in `gamepadForwardState.held` via `recordGamepadPress`/`recordGamepadRelease`.
- `OverlayWindow` is constructed before `Shortcuts`, so wiring must tolerate the deferrer being absent during early startup.
- The renderer's back chain sends `focus-game` on B down; main receives it while B is still held.

Hypothesis: the game ignores gamepad input while unfocused, and only processes the closing B after `focusTarget()` makes it active. Deferring that OS focus call until the button is released should make the press invisible to the game.

## Goals / Non-Goals

**Goals:**

- Keep B as the back button and stop the closing press from reaching the game.
- Keep the overlay's UI state transition immediate (pass-through, window hidden) while only the OS focus return is deferred.
- Be platform-independent, with no new dependencies or native input capture.

**Non-Goals:**

- Exclusive evdev grab or HidHide integration.
- Changing the back button or any renderer behavior.
- Delaying focus for closes that happen while no gamepad button is held.

## Decisions

### Defer only `OverlayController.focusTarget()`

`assertGameActive` keeps its immediate state transition: `isInteractable = false`, `poeWindow.isActive = true`, `onGameActive()`. Only the OS focus call is passed through the deferrer. Deferring the whole transition would leave the overlay interactive after the user asked to close it, letting it intercept clicks during the wait.

### A small fork-owned gate owns the pending focus

Add `main/src/shortcuts/gamepad-focus.ts` with a pure gate:

- `request(fn)` runs `fn` immediately when no button is held; otherwise stores it as the single pending callback and arms a safety timer.
- `setHeld(held)` flushes the pending callback when the last button is released.
- `cancel()` drops the pending callback and timer.
- The timer is injectable for tests; the default is `setTimeout` with a 1500 ms delay, `unref()`ed.

A single pending callback is enough because focus requests are idempotent (the latest one wins). The timeout is a safety net for a missed release (input read failure, pad removal); the adapter already emits synthetic releases on pad loss, which normally flushes first.

### `Shortcuts` feeds the gate and registers the deferrer

`Shortcuts` calls `gate.setHeld(this.gamepadForwardState.held.size > 0)` after every button press/release and flushes on an adapter status other than `connected`. It exposes `deferGameFocus(fn)` and, in its constructor, calls `overlay.setGameFocusDeferrer((fn) => this.deferGameFocus(fn))`. Registering from `Shortcuts` avoids `main.ts` ordering changes: until `Shortcuts` exists, `OverlayWindow` has no deferrer and focuses immediately (the pre-existing behavior).

### `OverlayWindow` cancels a stale pending focus

`OverlayWindow` keeps a `focusGeneration` counter. `assertGameActive` increments it, captures the value, and passes a callback that calls `focusTarget()` only if the generation still matches. `assertOverlayActive` increments the counter before activating the overlay, so a pending game focus is canceled when the user reopens the overlay. This also covers repeated active/passive transitions while a button is held.

### Held state includes every gamepad button

The gate waits for all held buttons, not only B. If a user closes the overlay with the keyboard while holding any pad button, the game focus waits for the release; this is consistent with the goal of not leaking input into the game at the moment focus changes. Sticks are not considered: a deflected stick does not block the focus return.

## Risks / Trade-offs

- **Wrong root cause** → the first task verifies that closing the overlay with the hotkey (not B) leaves the in-game inventory open and that B while a window is open does not close it. If either check fails, stop and revise the change; do not implement the deferral.
- **Game queues the B down while unfocused** → deferring focus would not help. The manual test in the first task catches this before implementation; the fallback is a separate exclusive-input change.
- **Slow focus return** → focus is delayed by the press duration (typically well under 300 ms). The 1500 ms timeout bounds the worst case; if the user holds B that long, the game may still process it. Acceptable trade-off for a safety net.
- **Missed release** → the adapter polls every 16 ms and emits synthetic releases on pad loss, so a missed release is unlikely; the timeout is the final fallback.
- **Upstream merge** → the `OverlayWindow` change is a small localized addition (a setter and a guard around `focusTarget`), formatted like the surrounding code; no upstream logic is restructured.

## Migration Plan

1. Run the diagnostic test; stop if the hypothesis fails.
2. Add the gate and its inline tests.
3. Wire held state, status flushing, and the deferrer in `Shortcuts`.
4. Add the generation guard to `OverlayWindow`.
5. Verify with the main/renderer checks, then on Linux hardware (inventory open, B close, hotkey close, reactivation) and Windows hardware.

Rollback: remove the deferrer registration and the generation guard; the focus path returns to the previous immediate behavior with no data or config changes.

## Open Questions

None. The only unresolved fact is the diagnostic result, and it gates implementation rather than changing the approach.
