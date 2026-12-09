/**
 * Fork: gamepad support — modifier-first arbitration for shortcut buttons
 * that also participate in a registered gamepad combination.
 *
 * A registered combination ("R3 + X") is parsed into its modifier (the first
 * listed button; the settings recorder stores press order) and its action
 * keys (the rest). A button press is forwarded to the overlay renderer
 * unless it is an action key of a combination whose modifier is currently
 * held — the chord is being assembled and will fire instead. Releases are
 * always forwarded (the renderer treats a stray `up` as a no-op hold
 * release), and capture mode (settings binding UI) forwards everything.
 *
 * A combination's action fires only when it was assembled modifier-first:
 * every action key's latest press must come after the modifier's latest
 * press. On a reverse-order assembly the single-press delivery already ran,
 * so the combo action is suppressed — every press does exactly one
 * deterministic thing, with no timers. Re-pressing an action key while the
 * modifier stays held updates its sequence, so repeat chords keep firing.
 */

export interface GamepadCombo {
  combo: string;
  modifier: string;
  actionKeys: string[];
}

/**
 * Live chord state fed by the gamepad DOWN/UP events: the currently held
 * buttons and, per button, the sequence number of its latest press.
 */
export interface GamepadForwardState {
  held: Set<string>;
  pressSeq: Map<string, number>;
  counter: number;
}

export function createGamepadForwardState(): GamepadForwardState {
  return { held: new Set(), pressSeq: new Map(), counter: 0 };
}

/** Parses a combo string: the first listed button is the modifier. */
export function parseGamepadCombo(combo: string): GamepadCombo {
  const buttons = combo.split(" + ");
  return { combo, modifier: buttons[0], actionKeys: buttons.slice(1) };
}

/** Parses combo strings into a map keyed by the combo string itself. */
export function parseGamepadCombos(
  combos: string[],
): Map<string, GamepadCombo> {
  return new Map(combos.map((combo) => [combo, parseGamepadCombo(combo)]));
}

/** Records a button press: updates the held set and the press sequence. */
export function recordGamepadPress(
  state: GamepadForwardState,
  button: string,
): void {
  state.held.add(button);
  state.pressSeq.set(button, ++state.counter);
}

/** Records a button release: updates the held set only. */
export function recordGamepadRelease(
  state: GamepadForwardState,
  button: string,
): void {
  state.held.delete(button);
}

/**
 * Forwarding predicate for a button event: `false` only for a press of an
 * action key whose combination modifier is currently held (capture mode and
 * all releases are always forwarded).
 */
export function isGamepadButtonForwarded(
  button: string,
  phase: "down" | "up",
  state: GamepadForwardState,
  combos: Map<string, GamepadCombo>,
  capture: boolean,
): boolean {
  if (capture) return true;
  if (phase === "up") return true;
  for (const combo of combos.values()) {
    if (combo.actionKeys.includes(button) && state.held.has(combo.modifier)) {
      return false;
    }
  }
  return true;
}

/**
 * Whether a completed combination's action should fire: every action key's
 * latest press must come after the modifier's latest press (modifier-first
 * assembly). A reverse-order assembly already delivered the single-press
 * action and is suppressed.
 */
export function comboActionFires(
  combo: GamepadCombo,
  state: GamepadForwardState,
): boolean {
  const modifierSeq = state.pressSeq.get(combo.modifier) ?? 0;
  return combo.actionKeys.every(
    (key) => (state.pressSeq.get(key) ?? 0) > modifierSeq,
  );
}

if (import.meta.vitest) {
  const { it, expect } = import.meta.vitest;

  const COMBOS = parseGamepadCombos(["R3 + X"]);

  function press(state: GamepadForwardState, button: string): boolean {
    recordGamepadPress(state, button);
    return isGamepadButtonForwarded(button, "down", state, COMBOS, false);
  }

  it("forwards an action key pressed alone", () => {
    const state = createGamepadForwardState();
    expect(press(state, "X")).toBe(true);
  });

  it("does not forward an action key while its modifier is held", () => {
    const state = createGamepadForwardState();
    expect(press(state, "R3")).toBe(true);
    expect(press(state, "X")).toBe(false);
  });

  it("forwards the modifier alone (it maps to no renderer intent)", () => {
    const state = createGamepadForwardState();
    expect(press(state, "R3")).toBe(true);
  });

  it("always forwards releases, even combo members", () => {
    const state = createGamepadForwardState();
    recordGamepadPress(state, "R3");
    recordGamepadPress(state, "X");
    recordGamepadRelease(state, "X");
    expect(isGamepadButtonForwarded("X", "up", state, COMBOS, false)).toBe(
      true,
    );
  });

  it("suppresses a reverse-order combination assembly", () => {
    const state = createGamepadForwardState();
    // the single-press delivery already ran: X is forwarded
    expect(press(state, "X")).toBe(true);
    recordGamepadPress(state, "R3");
    expect(comboActionFires(COMBOS.get("R3 + X")!, state)).toBe(false);
  });

  it("fires a modifier-first combination", () => {
    const state = createGamepadForwardState();
    recordGamepadPress(state, "R3");
    recordGamepadPress(state, "X");
    expect(comboActionFires(COMBOS.get("R3 + X")!, state)).toBe(true);
  });

  it("fires a repeat chord (re-press while the modifier stays held)", () => {
    const state = createGamepadForwardState();
    recordGamepadPress(state, "R3");
    recordGamepadPress(state, "X");
    expect(comboActionFires(COMBOS.get("R3 + X")!, state)).toBe(true);
    recordGamepadRelease(state, "X");
    recordGamepadPress(state, "X");
    expect(comboActionFires(COMBOS.get("R3 + X")!, state)).toBe(true);
  });

  it("forwards everything during capture mode", () => {
    const state = createGamepadForwardState();
    recordGamepadPress(state, "R3");
    expect(isGamepadButtonForwarded("X", "down", state, COMBOS, true)).toBe(
      true,
    );
    expect(isGamepadButtonForwarded("RT", "down", state, COMBOS, true)).toBe(
      true,
    );
  });

  it("suppresses both action keys of combos sharing a modifier", () => {
    const combos = parseGamepadCombos(["R3 + RT", "R3 + X"]);
    const state = createGamepadForwardState();
    recordGamepadPress(state, "R3");
    expect(isGamepadButtonForwarded("RT", "down", state, combos, false)).toBe(
      false,
    );
    expect(isGamepadButtonForwarded("X", "down", state, combos, false)).toBe(
      false,
    );
  });

  it("parses a combo string into modifier and action keys", () => {
    expect(parseGamepadCombo("R3 + X")).toEqual({
      combo: "R3 + X",
      modifier: "R3",
      actionKeys: ["X"],
    });
  });
}
