/**
 * Fork: gamepad support — adapter between gamepad-node (SDL2, standard
 * Gamepad API snapshots) and the app's existing button/combo/axis contract.
 *
 * gamepad-node only exposes polled snapshots, so the adapter does edge
 * detection here. Combo strings stay unchanged ("R3 + RT"); the verbatim
 * down/up events feed the existing modifier-first arbitration.
 */
import type { GamepadManager, GamepadState } from "gamepad-node";
import { parseGamepadCombos, type GamepadCombo } from "./gamepad-forward";

// SDL standard logical button index -> the app's button names. Index 16
// (guide) is intentionally ignored.
const STANDARD_BUTTONS = [
  "A",
  "B",
  "X",
  "Y",
  "LB",
  "RB",
  "LT",
  "RT",
  "SELECT",
  "START",
  "L3",
  "R3",
  "DPAD_UP",
  "DPAD_DOWN",
  "DPAD_LEFT",
  "DPAD_RIGHT",
] as const;

// GamepadManager swallows device-open errors, so a recognized controller
// with no usable snapshot is the only available signal for this cause.
export const OPEN_FAILED_CAUSE =
  "controller could not be opened (check input device permissions)";

export type GamepadAdapterEvent =
  | { kind: "button"; button: string; phase: "down" | "up" }
  | { kind: "combo"; combo: string; phase: "down" | "up" }
  | { kind: "axis"; x: number; y: number }
  | {
      kind: "status";
      state: "connected" | "disconnected" | "unavailable";
      cause?: string;
    };

export interface GamepadPollState {
  activeId: string | null;
  held: Set<string>;
  activeCombos: Set<string>;
  axis: { x: number; y: number };
  status: "connected" | "disconnected" | "unavailable";
}

export interface GamepadPollInput {
  gamepads: Array<GamepadState | undefined>;
  controllerDevices: Array<{ name: string }>;
  combos: Map<string, GamepadCombo>;
}

export function createGamepadPollState(): GamepadPollState {
  return {
    activeId: null,
    held: new Set(),
    activeCombos: new Set(),
    axis: { x: 0, y: 0 },
    status: "disconnected",
  };
}

/**
 * One active pad, deterministic: an SDL-recognized controller wins; a
 * generic joystick is used only when no recognized controller is enumerated
 * (so a keyboard's joystick interface cannot shadow an unopenable pad).
 */
export function selectGamepad(
  gamepads: Array<GamepadState | undefined>,
  controllerDevices: Array<{ name: string }>,
): GamepadState | null {
  const pads = gamepads.filter((pad): pad is GamepadState => pad !== undefined);
  const controller = pads.find((pad) =>
    controllerDevices.some((device) => device.name === pad.id),
  );
  if (controller) return controller;
  if (controllerDevices.length > 0) return null;
  return pads[0] ?? null;
}

/** Releases synthetic button holds and centers the stick on pad loss. */
function releasePad(state: GamepadPollState, events: GamepadAdapterEvent[]) {
  for (const button of state.held) {
    events.push({ kind: "button", button, phase: "up" });
  }
  if (state.axis.x !== 0 || state.axis.y !== 0) {
    events.push({ kind: "axis", x: 0, y: 0 });
  }
  // no combo-up: it would run the combo release side effects (overlay pin)
  // for a pad that simply went away
  state.held.clear();
  state.activeCombos.clear();
  state.axis = { x: 0, y: 0 };
}

/**
 * Applies one polled snapshot set to the state and returns the observable
 * changes in emission order: buttons, then combos, then the stick.
 */
export function pollGamepad(
  state: GamepadPollState,
  input: GamepadPollInput,
): GamepadAdapterEvent[] {
  const events: GamepadAdapterEvent[] = [];
  const pad = selectGamepad(input.gamepads, input.controllerDevices);

  if (!pad) {
    if (state.activeId !== null) {
      releasePad(state, events);
      state.activeId = null;
    }
    const next =
      input.controllerDevices.length > 0 ? "unavailable" : "disconnected";
    if (state.status !== next) {
      state.status = next;
      events.push({
        kind: "status",
        state: next,
        cause: next === "unavailable" ? OPEN_FAILED_CAUSE : undefined,
      });
    }
    return events;
  }

  if (state.activeId !== pad.id) {
    releasePad(state, events);
    state.activeId = pad.id;
  }
  if (state.status !== "connected") {
    state.status = "connected";
    events.push({ kind: "status", state: "connected" });
  }

  const pressedNow = new Set<string>();
  STANDARD_BUTTONS.forEach((button, index) => {
    if (pad.buttons[index]?.pressed && !state.held.has(button)) {
      pressedNow.add(button);
    }
  });

  // A chord can complete within one poll. Emit its modifier before its
  // action keys so the press-order arbitration still sees modifier-first.
  const modifierFirst = new Set<string>();
  for (const combo of input.combos.values()) {
    const buttons = [combo.modifier, ...combo.actionKeys];
    if (
      buttons.every(
        (button) => state.held.has(button) || pressedNow.has(button),
      )
    ) {
      if (pressedNow.has(combo.modifier)) modifierFirst.add(combo.modifier);
    }
  }

  STANDARD_BUTTONS.forEach((button, index) => {
    if (pad.buttons[index]?.pressed) return;
    if (!state.held.delete(button)) return;
    events.push({ kind: "button", button, phase: "up" });
  });
  for (const button of STANDARD_BUTTONS.filter(
    (button) => pressedNow.has(button) && modifierFirst.has(button),
  ).concat(
    STANDARD_BUTTONS.filter(
      (button) => pressedNow.has(button) && !modifierFirst.has(button),
    ),
  )) {
    state.held.add(button);
    events.push({ kind: "button", button, phase: "down" });
  }

  const activeCombos = new Set<string>();
  for (const combo of input.combos.values()) {
    if (
      [combo.modifier, ...combo.actionKeys].every((button) =>
        state.held.has(button),
      )
    ) {
      activeCombos.add(combo.combo);
    }
  }
  for (const combo of activeCombos) {
    if (!state.activeCombos.has(combo)) {
      events.push({ kind: "combo", combo, phase: "down" });
    }
  }
  for (const combo of state.activeCombos) {
    if (!activeCombos.has(combo)) {
      events.push({ kind: "combo", combo, phase: "up" });
    }
  }
  state.activeCombos = activeCombos;

  const x = pad.axes[0] ?? 0;
  const y = pad.axes[1] ?? 0;
  if (x !== state.axis.x || y !== state.axis.y) {
    state.axis = { x, y };
    events.push({ kind: "axis", x, y });
  }

  return events;
}

export interface GamepadAdapterOptions {
  onButton: (button: string, phase: "down" | "up") => void;
  onCombo: (combo: string, phase: "down" | "up") => void;
  onAxis: (x: number, y: number) => void;
  onStatus: (
    state: "connected" | "disconnected" | "unavailable",
    cause?: string,
  ) => void;
  pollMs?: number;
  /** Test seams: a fake manager and controller list. */
  manager?: GamepadManager;
  getControllerDevices?: () => Array<{ name: string }>;
}

export class GamepadAdapter {
  private manager?: GamepadManager;
  private controllerDevices: () => Array<{ name: string }> = () => [];
  private timer?: ReturnType<typeof setInterval>;
  private state = createGamepadPollState();
  private combos = new Map<string, GamepadCombo>();

  constructor(private readonly options: GamepadAdapterOptions) {}

  /**
   * Loads the ESM-only backend lazily so a missing/broken SDL install is
   * reported as unavailable instead of aborting app startup.
   */
  async start(): Promise<void> {
    if (this.manager) return;
    try {
      let manager = this.options.manager;
      let controllerDevices = this.options.getControllerDevices;
      if (!manager) {
        const gamepadNode = await import("gamepad-node");
        manager = new gamepadNode.GamepadManager();
        controllerDevices ??= () => gamepadNode.getSdl().controller.devices;
      }
      this.manager = manager;
      this.controllerDevices = controllerDevices ?? (() => []);
      manager.on("gamepadconnected", this.refresh);
      manager.on("gamepaddisconnected", this.refresh);
      this.timer = setInterval(this.refresh, this.options.pollMs ?? 16);
      this.timer.unref();
      this.options.onStatus("disconnected");
      this.poll();
    } catch (err) {
      const cause = err instanceof Error ? err.message : String(err);
      this.options.onStatus("unavailable", cause);
    }
  }

  stop() {
    if (this.timer !== undefined) clearInterval(this.timer);
    this.timer = undefined;
    this.manager?.off("gamepadconnected", this.refresh);
    this.manager?.off("gamepaddisconnected", this.refresh);
    try {
      this.manager?.destroy();
    } catch {
      // process teardown only
    }
    this.manager = undefined;
    this.state = createGamepadPollState();
  }

  setCombos(combos: Map<string, GamepadCombo>) {
    this.combos = combos;
  }

  private readonly refresh = () => {
    this.poll();
  };

  private poll() {
    if (!this.manager) return;
    const events = pollGamepad(this.state, {
      gamepads: this.manager.getGamepads(),
      controllerDevices: this.controllerDevices(),
      combos: this.combos,
    });
    for (const event of events) {
      if (event.kind === "button") {
        this.options.onButton(event.button, event.phase);
      } else if (event.kind === "combo") {
        this.options.onCombo(event.combo, event.phase);
      } else if (event.kind === "axis") {
        this.options.onAxis(event.x, event.y);
      } else {
        this.options.onStatus(event.state, event.cause);
      }
    }
  }
}

if (import.meta.vitest) {
  const { it, expect } = import.meta.vitest;

  function pad(
    id: string,
    pressed: string[] = [],
    axes: number[] = [0, 0],
  ): GamepadState {
    return {
      id,
      index: 0,
      connected: true,
      buttons: STANDARD_BUTTONS.map((button) => ({
        pressed: pressed.includes(button),
        value: pressed.includes(button) ? 1 : 0,
      })),
      axes,
    };
  }

  function poll(
    state: GamepadPollState,
    gamepads: Array<GamepadState | undefined>,
    controllerDevices: Array<{ name: string }> = [],
    combos = new Map<string, GamepadCombo>(),
  ) {
    return pollGamepad(state, { gamepads, controllerDevices, combos });
  }

  it("prefers a recognized controller over generic joysticks", () => {
    const controller = pad("8BitDo Pro 2", ["A"]);
    const joystick = pad("Keyboard Joystick", ["B"]);
    expect(
      selectGamepad([joystick, controller], [{ name: "8BitDo Pro 2" }])?.id,
    ).toBe("8BitDo Pro 2");

    const state = createGamepadPollState();
    const events = poll(
      state,
      [joystick, controller],
      [{ name: "8BitDo Pro 2" }],
    );
    expect(events).toContainEqual({
      kind: "button",
      button: "A",
      phase: "down",
    });
    expect(events).not.toContainEqual({
      kind: "button",
      button: "B",
      phase: "down",
    });
  });

  it("falls back to a generic joystick when no controller is present", () => {
    const state = createGamepadPollState();
    const events = poll(state, [pad("Keyboard Joystick", ["A"])]);
    expect(events).toContainEqual({ kind: "status", state: "connected" });
    expect(events).toContainEqual({
      kind: "button",
      button: "A",
      phase: "down",
    });
  });

  it("reports unavailable for a recognized controller that cannot be opened", () => {
    const state = createGamepadPollState();
    const events = poll(
      state,
      [pad("Keyboard Joystick", ["A"])],
      [{ name: "8BitDo Pro 2" }],
    );
    expect(events).toEqual([
      {
        kind: "status",
        state: "unavailable",
        cause: OPEN_FAILED_CAUSE,
      },
    ]);
  });

  it("activates and releases a modifier-first combination", () => {
    const combos = parseGamepadCombos(["R3 + RT"]);
    const state = createGamepadPollState();

    poll(state, [pad("Pad", ["R3"])], [], combos);
    const down = poll(state, [pad("Pad", ["R3", "RT"])], [], combos);
    expect(down).toContainEqual({
      kind: "button",
      button: "RT",
      phase: "down",
    });
    expect(down).toContainEqual({
      kind: "combo",
      combo: "R3 + RT",
      phase: "down",
    });

    const up = poll(state, [pad("Pad", ["R3"])], [], combos);
    expect(up).toContainEqual({ kind: "button", button: "RT", phase: "up" });
    expect(up).toContainEqual({
      kind: "combo",
      combo: "R3 + RT",
      phase: "up",
    });
  });

  it("orders a chord completed in one poll modifier-first", () => {
    const combos = parseGamepadCombos(["R3 + RT"]);
    const state = createGamepadPollState();

    const events = poll(state, [pad("Pad", ["R3", "RT"])], [], combos);
    const presses = events.flatMap((event) =>
      event.kind === "button" && event.phase === "down" ? [event.button] : [],
    );
    // RT comes before R3 in the standard index order; the adapter must
    // reorder them so the modifier is recorded first
    expect(presses).toEqual(["R3", "RT"]);
    expect(events).toContainEqual({
      kind: "combo",
      combo: "R3 + RT",
      phase: "down",
    });
  });

  it("releases held buttons and centers the stick when the pad is lost", () => {
    const combos = parseGamepadCombos(["R3 + RT"]);
    const state = createGamepadPollState();
    poll(state, [pad("Pad", ["R3", "RT"], [0.9, 0.2])], [], combos);

    const events = poll(state, [], [], combos);
    expect(events).toContainEqual({
      kind: "button",
      button: "R3",
      phase: "up",
    });
    expect(events).toContainEqual({
      kind: "button",
      button: "RT",
      phase: "up",
    });
    expect(events).toContainEqual({ kind: "axis", x: 0, y: 0 });
    expect(events).toContainEqual({ kind: "status", state: "disconnected" });
    expect(events).not.toContainEqual({
      kind: "combo",
      combo: "R3 + RT",
      phase: "up",
    });
  });

  it("emits the stick only when it changes", () => {
    const state = createGamepadPollState();
    const first = poll(state, [pad("Pad", [], [0.5, -0.25])]);
    expect(first).toContainEqual({ kind: "axis", x: 0.5, y: -0.25 });

    const second = poll(state, [pad("Pad", [], [0.5, -0.25])]);
    expect(second).not.toContainEqual(
      expect.objectContaining({ kind: "axis" }),
    );
  });
}
