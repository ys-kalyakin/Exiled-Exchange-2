/**
 * Fork: gamepad support — keeps the game focus return pending while a pad
 * button is still held.
 *
 * The back chain closes the overlay on B down. Focusing the game before B is
 * released makes the game process the same press (its inventory closes along
 * with the overlay). The gate flushes on the last release and has a safety
 * timeout for a release that was never observed.
 */

export interface GameFocusGate {
  /** Runs now when no button is held, otherwise after the last release. */
  request: (focus: () => void) => void;
  /** Updates the held-button state; releasing the last button flushes. */
  setHeld: (held: boolean) => void;
  /** Drops a pending focus (the overlay was activated again). */
  cancel: () => void;
}

export interface GameFocusGateOptions {
  timeoutMs?: number;
  /** Timer seam for tests; returns a cancel function. */
  schedule?: (flush: () => void, ms: number) => () => void;
}

export function createGameFocusGate(
  options: GameFocusGateOptions = {},
): GameFocusGate {
  const timeoutMs = options.timeoutMs ?? 1500;
  const schedule =
    options.schedule ??
    ((flush, ms) => {
      const handle = setTimeout(flush, ms);
      handle.unref();
      return () => {
        clearTimeout(handle);
      };
    });

  let held = false;
  let pending: (() => void) | null = null;
  let cancelTimer: (() => void) | null = null;

  function clearTimer() {
    cancelTimer?.();
    cancelTimer = null;
  }

  function flush() {
    clearTimer();
    const focus = pending;
    pending = null;
    focus?.();
  }

  return {
    request(focus) {
      if (!held) {
        focus();
        return;
      }
      pending = focus;
      cancelTimer ??= schedule(flush, timeoutMs);
    },
    setHeld(next) {
      if (next === held) return;
      held = next;
      if (!held) flush();
    },
    cancel() {
      clearTimer();
      pending = null;
    },
  };
}

if (import.meta.vitest) {
  const { it, expect } = import.meta.vitest;

  function setup() {
    const scheduled: Array<() => void> = [];
    const gate = createGameFocusGate({
      timeoutMs: 1500,
      schedule: (flush) => {
        scheduled.push(flush);
        return () => {
          const index = scheduled.indexOf(flush);
          if (index >= 0) scheduled.splice(index, 1);
        };
      },
    });
    return { gate, scheduled };
  }

  it("runs a focus request immediately while no button is held", () => {
    const { gate, scheduled } = setup();
    let focused = 0;
    gate.request(() => focused++);
    expect(focused).toBe(1);
    expect(scheduled).toHaveLength(0);
  });

  it("defers while held and flushes on the last release", () => {
    const { gate, scheduled } = setup();
    let focused = 0;
    gate.setHeld(true);
    gate.request(() => focused++);
    expect(focused).toBe(0);
    expect(scheduled).toHaveLength(1);

    gate.setHeld(false);
    expect(focused).toBe(1);
    expect(scheduled).toHaveLength(0);
  });

  it("keeps only the latest pending focus", () => {
    const { gate } = setup();
    const calls: string[] = [];
    gate.setHeld(true);
    gate.request(() => calls.push("first"));
    gate.request(() => calls.push("second"));
    gate.setHeld(false);
    expect(calls).toEqual(["second"]);
  });

  it("flushes on the safety timeout", () => {
    const { gate, scheduled } = setup();
    let focused = 0;
    gate.setHeld(true);
    gate.request(() => focused++);
    scheduled[0]();
    expect(focused).toBe(1);

    gate.setHeld(false);
    expect(focused).toBe(1);
  });

  it("cancel drops a pending focus and its timer", () => {
    const { gate, scheduled } = setup();
    let focused = 0;
    gate.setHeld(true);
    gate.request(() => focused++);
    gate.cancel();
    expect(scheduled).toHaveLength(0);

    gate.setHeld(false);
    expect(focused).toBe(0);
  });
}
