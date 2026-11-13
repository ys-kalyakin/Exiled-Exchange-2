import type { IpcEventPayload } from "../../../ipc/types";
import type { ServerEvents } from "../server";

type OverlayStatusPayload = IpcEventPayload<"MAIN->CLIENT::overlay-status">;

/**
 * Tracks overlay backend health and broadcasts `MAIN->CLIENT::overlay-status`
 * to clients on state transitions only: `attached` (overlay bound to the game
 * window), `waiting` (a game window title is configured but no game window is
 * attached) and `backend-failed` (the backend could not start, e.g. the
 * Wayland KWin bridge).
 *
 * Composed from three existing signals: the bridge start outcome (main.ts),
 * the attach callback (OverlayWindow) and the OverlayController detach event
 * (game window gone).
 */
export class OverlayStatus {
  private state: OverlayStatusPayload["state"] | undefined;

  constructor(
    private server: ServerEvents,
    private backend: OverlayStatusPayload["backend"],
  ) {}

  /** A game window title was applied (OverlayWindow.updateOpts). */
  titleApplied(windowTitle: string) {
    if (!windowTitle) return;
    // seeds the initial wait only: an active attachment must not flap to
    // waiting on every config save, and a backend failure dominates until
    // it recovers
    if (this.state === undefined) {
      this.emit("waiting");
    }
  }

  /** The overlay attached to the game window (OverlayWindow attach callback). */
  attached() {
    this.emit("attached");
  }

  /** The game window went away (OverlayController detach event). */
  detached() {
    // the configured title keeps being retried by the backend, so the
    // overlay is waiting again; a backend failure is not recovered by this
    if (this.state === "attached") {
      this.emit("waiting");
    }
  }

  /** The backend failed to start (main.ts); the detail names the component. */
  backendFailed(detail: string) {
    this.emit("backend-failed", detail);
  }

  private emit(state: OverlayStatusPayload["state"], detail?: string) {
    if (this.state === state) return;
    this.state = state;
    this.server.sendEventTo("broadcast", {
      name: "MAIN->CLIENT::overlay-status",
      payload: { state, backend: this.backend, detail },
    });
  }
}
