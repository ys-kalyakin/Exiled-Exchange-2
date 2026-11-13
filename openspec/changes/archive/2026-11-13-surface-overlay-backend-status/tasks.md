# Tasks

## 1. Main: status tracking and event

- [x] 1.1 Add `MAIN->CLIENT::overlay-status` (`{ state: "attached" | "waiting" | "backend-failed", backend, detail? }`) in `ipc/types.ts`; verify both packages pass `npm run check-types`
- [x] 1.2 Implement the status tracker in `main/src/windowing` fed by the bridge start outcome (main.ts), the attach callback (`OverlayWindow.ts`) and the title-applied-without-attach waiting state; emit on transitions only. Verify: game closed → `waiting`; game opens → `attached`; forced bridge failure on Wayland → `backend-failed` with detail; `main` `npm run lint && npm run check-types`

## 2. Renderer surfaces

- [x] 2.1 Add the `backend-failed` banner in `OverlayWindow.vue` (injection-banner pattern) and the waiting hint in `LoadingAnimation.vue` naming the configured game window title; add English i18n keys. Verify in dev: forced bridge failure shows the banner, closed game shows the hint, game open shows neither
- [x] 2.2 Add the settings status line (state + backend kind) in `SettingsWindow.vue`. Verify in dev: the line reflects each state transition

## 3. Integration verification

- [x] 3.1 Renderer: `npm run lint && npm run check-types && npm run test`
- [x] 3.2 Main: `npm run lint && npm run check-types`
- [ ] 3.3 Manual smoke on KDE Wayland (and Windows/X11 where available): bridge failure → banner; game closed → spinner hint with title; game running → attached, no banner — record results in the change notes

## Workflow follow-up

- Archive via `/opsx:archive surface-overlay-backend-status` (syncs deltas into master specs)

## Smoke notes (partial, 2026-11-13, KDE Wayland, game running via Proton)

Environment: Fedora 45, KDE Plasma Wayland, PoE2 running; dev app built from this branch (renderer Vite 5173 + main dev), events observed over the `ws://127.0.0.1:8584/events` WebSocket with a recording client.

Verified live:

- App boot with the game running: KWin bridge started, `MAIN->OVERLAY::overlay-attached` fired, no `backend-failed` status was ever emitted → banner path correctly silent (game running → attached, no banner).
- All boot transitions (`waiting` → `attached`) completed inside the first ~600 ms, before an external observer could connect; state afterwards is `attached`.
- Transitions-only dedupe works live: re-delivering `CLIENT->MAIN::update-host-config` (same values the renderer pushes) re-fires `overlay-attached` (unconditional legacy event) while the tracker emits **no** duplicate `overlay-status`; re-applying a bogus window title produced no detach (package keeps the old target), and restoring the real title re-fired attach with a correctly deduped status.
- State machine verified by driving `OverlayStatus` directly (bundled once with esbuild): title-without-attach → `waiting`; attach → `attached`; config save while attached → no flap; game closes → `waiting`; bridge failure → `backend-failed` with detail; failure dominates detach/title; attach recovers (clears `backend-failed`); repeated emits deduped.

Still to verify (needs closing the game / breaking the bridge — not done while the session was in use):

- `waiting` hint visible in the loading area with the configured title when the game is closed.
- Forced bridge failure shows the red `backend-failed` banner and it clears on recovery.
- Settings status line visual check (state + backend kind) — the overlay page received the boot-time `attached` status, so the line should read "attached to the game window (Wayland (KWin))"; confirm on screen.

