# Proposal

## Why

Pressing B to leave an active overlay also closes the in-game inventory. The suspected cause is focus timing, not background gamepad delivery: the back chain returns OS focus to the game while B is still held, the game (once focused) processes that press, and the inventory toggles. The game already ignores the pad while it is unfocused, which is why other buttons do nothing under the overlay.

Deferring the focus return until all gamepad buttons are released should make the closing press invisible to the game while keeping B as the back button, without exclusive input capture or a native helper.

## What Changes

- The main process SHALL delay returning focus to the game when the overlay leaves its active state while gamepad buttons are held; the focus return happens when the last held button is released.
- The overlay SHALL still become pass-through immediately, so the UI does not stay interactive while focus is pending.
- A short safety timeout SHALL perform the focus return if a release is never observed (for example an input read failure), and a pad disconnect or a new overlay activation SHALL end the deferral — the new activation cancels it.
- No change to the B back chain, combos, navigation, device detection, or the renderer input contract.

Out of scope: exclusive evdev/HID capture, HidHide integration, changing the default back button, and deferring focus for non-gamepad closes while no pad button is held (those keep returning focus immediately).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `gamepad-navigation`: adds a requirement that focus returns to the game only after a gamepad-triggered unpin's buttons are released, with a safety timeout and cancellation on re-activation.

## Impact

Code: `main/src/shortcuts/Shortcuts.ts` (held-button state and deferral), `main/src/windowing/OverlayWindow.ts` (focus guard and pending-focus cancellation), `main/src/main.ts` (wiring after `Shortcuts` is created), plus a small fork-owned helper with inline tests if the gate logic is extracted.

Upstream merge impact: `OverlayWindow.ts` and `main.ts` are shared with upstream; changes stay inside small localized fork blocks with upstream formatting. The rest is fork-owned. No renderer changes.

Platform impact: affects the gamepad feature; no new dependencies and no platform-specific input capture, so the behavior is the same on Windows and Linux. Hardware verification is still required on both, with Linux (Wayland) available in this environment and Windows on the user's target machine.

Risk: the hypothesis must be confirmed first. If closing the overlay with the keyboard hotkey (not B) still closes the in-game inventory, focus return is not the cause and this change must be revised before implementation.
