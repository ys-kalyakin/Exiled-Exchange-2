# Tasks

## 1. Confirm the root cause

- [x] 1.1 Run the diagnostic on the current build: open the in-game inventory, activate the overlay, then close it with the overlay hotkey (not B) and check whether the inventory stays open; separately press B while an overlay window/popover is open (so the overlay stays active) and check whether the inventory stays open. Stop and revise the change if either check shows the game closing the inventory without a gamepad-triggered focus return.

## 2. Focus gate

- [x] 2.1 Add `main/src/shortcuts/gamepad-focus.ts` with the pure gate (immediate request when idle, single pending request while held, flush on release, safety timeout, cancel, replacement) and inline vitest cases for each path; verify `cd main && npx vitest run src/shortcuts/gamepad-focus.ts` passes.

## 3. Wiring

- [x] 3.1 In `main/src/shortcuts/Shortcuts.ts`, update the gate's held state after every gamepad press/release and on a status other than `connected`, add `deferGameFocus`, and register the deferrer with the overlay in the constructor; verify `cd main && npm run check-types` passes.
- [x] 3.2 In `main/src/windowing/OverlayWindow.ts`, add the deferrer setter, pass `focusTarget` through it in `assertGameActive`, and invalidate a pending focus in `assertOverlayActive`; verify `cd main && npm run check-types` passes and the manual scenario shows the game focus waiting for the B release.

## 4. Verification

- [x] 4.1 Run `cd main && npm run lint && npm run check-types && npm test -- --run` and `cd renderer && npm run lint && npm run check-types && npm run test -- --run`; all pass.
- [x] 4.2 Linux hardware smoke on the current KDE Wayland session: with the inventory open, B closes the overlay and leaves the inventory unchanged; closing with the hotkey while no pad button is held returns focus immediately; reopening the overlay while B is held cancels the pending focus; unplugging the pad while B is held returns focus without waiting for the timeout.
- [ ] 4.3 Windows hardware smoke: repeat the B-close and hotkey-close checks on the target machine and record the result.

## Workflow follow-up

- Archive the change after the hardware checks and review are complete.
