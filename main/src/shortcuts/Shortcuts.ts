import { screen, globalShortcut } from "electron";
import { uIOhook, UiohookKey, UiohookWheelEvent } from "uiohook-napi";
import { getInjector } from "./InputInjector";
import { getKWinBridge, isWaylandBackend } from "electron-overlay-window-next";
import {
  isModKey,
  KeyToElectron,
  mergeTwoHotkeys,
} from "../../../ipc/KeyToCode";
import { typeInChat, stashSearch } from "./text-box";
import { WidgetAreaTracker } from "../windowing/WidgetAreaTracker";
import { HostClipboard } from "./HostClipboard";
import type {
  ShortcutAction,
  IpcEventPayload,
} from "../../../ipc/types";
import type { Logger } from "../RemoteLogger";
import type { OverlayWindow } from "../windowing/OverlayWindow";
import type { GameWindow } from "../windowing/GameWindow";
import type { GameConfig } from "../host-files/GameConfig";
import type { ServerEvents } from "../server";
import {
  comboActionFires,
  createGamepadForwardState,
  isGamepadButtonForwarded,
  parseGamepadCombos,
  recordGamepadPress,
  recordGamepadRelease,
  type GamepadCombo,
} from "./gamepad-forward";
import { createGameFocusGate } from "./gamepad-focus";
import { GamepadAdapter } from "./gamepad-node-adapter";

type UiohookKeyT = keyof typeof UiohookKey;
const UiohookToName = Object.fromEntries(
  Object.entries(UiohookKey).map(([k, v]) => [v, k]),
);

export class Shortcuts {
  private actions: ShortcutAction[] = [];
  private stashScroll = false;
  private logKeys = false;
  // the libuiohook keyboard hook resolves every system-wide keystroke
  // through the active layout DLL, and the kauffmann.no Programmer Dvorak
  // driver (kbddvp.dll 1.2.x) access-violates inside that call (#1022) —
  // so the hook only runs while a feature actually needs it
  private hookActive = false;
  private injector = getInjector();
  private areaTracker: WidgetAreaTracker;
  private clipboard: HostClipboard;
  private gamepad: GamepadAdapter;
  // fork: gamepad support — last reported connection state, replayed when
  // the settings window opens so the page shows the live state
  private gamepadStatus?: IpcEventPayload<"MAIN->CLIENT::gamepad-status">;
  // register() only (re)maps combinations on the adapter, so game focus
  // cycles never stack anything
  private gamepadComboActions = new Map<string, ShortcutAction>();
  // fork: gamepad support — parsed combinations for modifier-first
  // arbitration: combo-member shortcut buttons are forwarded while their
  // modifier is not held, and a reverse-order assembly suppresses the combo
  // action (see gamepad-forward.ts)
  private gamepadCombos = new Map<string, GamepadCombo>();
  private gamepadForwardState = createGamepadForwardState();
  // fork: gamepad support — the game focus waits for the release of the
  // button that closed the overlay, so the game does not process that press
  private gameFocusGate = createGameFocusGate();
  // fork: gamepad support — while the settings window is shown, combo
  // participants are forwarded too, so the binding UI can record them
  private gamepadCapture = false;

  static async create(
    logger: Logger,
    overlay: OverlayWindow,
    poeWindow: GameWindow,
    gameConfig: GameConfig,
    server: ServerEvents,
  ) {
    const shortcuts = new Shortcuts(
      logger,
      overlay,
      poeWindow,
      gameConfig,
      server,
    );
    return shortcuts;
  }

  private constructor(
    private logger: Logger,
    private overlay: OverlayWindow,
    private poeWindow: GameWindow,
    private gameConfig: GameConfig,
    private server: ServerEvents,
  ) {
    this.areaTracker = new WidgetAreaTracker(server, overlay);
    this.clipboard = new HostClipboard(logger);

    this.gamepad = this.createGamepad();
    this.overlay.setGameFocusDeferrer((focus) => {
      this.deferGameFocus(focus);
    });
    this.gamepadCaptureSubscription();
    // lazy backend load: a failure is reported as unavailable, not thrown
    void this.gamepad.start();
    this.logKeys = true;

    this.poeWindow.on("active-change", (isActive) => {
      process.nextTick(() => {
        if (isActive === this.poeWindow.isActive) {
          if (isActive) {
            this.register();
          } else {
            this.unregister();
          }
        }
      });
    });

    this.server.onEventAnyClient("CLIENT->MAIN::user-action", (e) => {
      if (e.action === "stash-search") {
        if (!this.injector.available) {
          this.logger.write(
            "error [Shortcuts] stash-search requires the input injection helper (ydotool), which is not available.",
          );
          return;
        }
        stashSearch(e.text, this.clipboard, this.overlay);
      }
    });

    uIOhook.on("keydown", (e) => {
      if (!this.logKeys) return;
      const pressed = eventToString(e);
      this.logger.write(`debug [Shortcuts] Keydown ${pressed}`);
    });
    uIOhook.on("keyup", (e) => {
      if (!this.logKeys) return;
      this.logger.write(
        `debug [Shortcuts] Keyup ${
          UiohookToName[e.keycode] || "not_supported_key"
        }`,
      );
    });

    // global wheel capture is impossible on Wayland; stash-scroll stays
    // disabled there and the renderer reports it as unavailable
    if (!isWaylandBackend()) {
      uIOhook.on("wheel", (e) => {
        if (!e.ctrlKey || !this.poeWindow.isActive || !this.stashScroll) return;

        if (!isStashArea(e, this.poeWindow)) {
          if (e.rotation > 0) {
            this.injector.keyTap(UiohookKey.ArrowRight);
          } else if (e.rotation < 0) {
            this.injector.keyTap(UiohookKey.ArrowLeft);
          }
        }
      });
    }
  }

  updateDelay(delay: number) {
    this.clipboard.updateDelay(delay);
  }

  /** Fork: gamepad support — builds the SDL-backed adapter callbacks. */
  private createGamepad(): GamepadAdapter {
    return new GamepadAdapter({
      onStatus: (state, cause) => {
        this.logger.write(
          `info [Shortcuts] gamepad ${state}${cause ? `: ${cause}` : ""}`,
        );
        this.sendGamepadStatus({ state, cause });
        // a disconnected or impaired pad cannot hold a button down anymore
        if (state !== "connected") this.gameFocusGate.setHeld(false);
      },
      onButton: (button, phase) => {
        // held buttons and press order drive the modifier-first arbitration
        // (see gamepad-forward.ts); B is not intercepted globally: while the
        // overlay is passive the button belongs to the game, when it is
        // active it is forwarded for the in-window back chain
        if (phase === "down") {
          recordGamepadPress(this.gamepadForwardState, button);
        } else {
          recordGamepadRelease(this.gamepadForwardState, button);
        }
        this.gameFocusGate.setHeld(this.gamepadForwardState.held.size > 0);
        this.forwardGamepadButton(button, phase);
      },
      onCombo: (combo, phase) => {
        // while the settings window records combos, the raw buttons are the
        // binding input; registered combinations must not fire their actions
        if (this.gamepadCapture) return;
        // a reverse-order assembly already delivered the single-press action
        // of a combo-member shortcut button
        if (this.comboActionSuppressed(combo)) return;
        const entry = this.gamepadComboActions.get(combo);
        if (!entry) return;
        if (phase === "down") {
          this.handleHotkey(entry, "gamepad");
        } else if (
          entry.action.type === "copy-item" &&
          entry.action.focusOverlay === false
        ) {
          // pin (not toggle): the item copy already ran while the overlay was
          // passive; toggling would unpin an already active overlay
          this.overlay.assertOverlayActive();
        }
      },
      onAxis: (x, y) => {
        this.forwardGamepadAxis(x, y);
      },
    });
  }

  /** Fork: gamepad support — defers focusing the game until pad buttons release. */
  private deferGameFocus(focus: () => void) {
    this.gameFocusGate.request(focus);
  }

  /** Fork: gamepad support — broadcasts the gamepad connection state. */
  private sendGamepadStatus(
    status: IpcEventPayload<"MAIN->CLIENT::gamepad-status">,
  ) {
    this.gamepadStatus = status;
    this.server.sendEventTo("broadcast", {
      name: "MAIN->CLIENT::gamepad-status",
      payload: status,
    });
  }

  /**
   * The hook thread is consumed by stash scrolling (wheel events), key
   * logging and the overlay Alt-hold visibility (OverlayVisibility listens
   * on it unconditionally, so on hook-capable backends the hook is always
   * needed); input injection posts events without it. On Wayland the hook
   * cannot capture global input, so the lazy start/stop machinery stays
   * gated for future consumers there.
   */
  private updateHookState() {
    const needed = this.stashScroll || this.logKeys || !isWaylandBackend();
    if (needed === this.hookActive) return;
    this.hookActive = needed;
    try {
      if (needed) {
        uIOhook.start();
      } else {
        uIOhook.stop();
      }
    } catch (err) {
      this.hookActive = false;
      this.logger.write(
        `error [Shortcuts] failed to ${needed ? "start" : "stop"} uIOhook: ${
          err instanceof Error ? err.message : err
        }`,
      );
    }
  }

  /**
   * Wayland backend: a KWin-registered shortcut fired. The id is the hotkey
   * sequence in KWin notation ("Ctrl+D"); dispatch every matching action.
   */
  handleExternalShortcut(sequence: string) {
    // KWin shortcuts fire globally; match the X11 behavior where shortcuts
    // are unregistered while the game is inactive
    if (!this.poeWindow.isActive) {
      return;
    }
    for (const entry of this.actions) {
      const kwinSequence = entry.shortcut.split(" + ").join("+");
      if (kwinSequence === sequence) {
        this.handleHotkey(entry);
      }
    }
  }

  updateActions(
    actions: ShortcutAction[],
    stashScroll: boolean,
    logKeys: boolean,
    restoreClipboard: boolean,
  ) {
    this.stashScroll = stashScroll;
    this.logKeys = logKeys;
    this.clipboard.updateOptions(restoreClipboard);
    this.updateHookState();

    const copyItemShortcut = mergeTwoHotkeys(
      "Ctrl + C",
      this.gameConfig.showModsKey,
    );
    if (copyItemShortcut !== "Ctrl + C") {
      actions.push({
        shortcut: copyItemShortcut,
        action: { type: "test-only" },
      });
    }

    const allShortcuts = new Set([
      "Ctrl + C",
      "Ctrl + V",
      "Ctrl + A",
      "Ctrl + F",
      "Ctrl + Enter",
      "Home",
      "Delete",
      "Enter",
      "ArrowUp",
      "ArrowRight",
      "ArrowLeft",
      copyItemShortcut,
    ]);

    for (const action of actions) {
      if (
        allShortcuts.has(action.shortcut) &&
        action.action.type !== "test-only"
      ) {
        this.logger.write(
          `error [Shortcuts] Hotkey "${action.shortcut}" reserved by the game will not be registered.`,
        );
      }
    }
    actions = actions.filter((action) => !allShortcuts.has(action.shortcut));

    const duplicates = new Set<string>();
    for (const action of actions) {
      if (allShortcuts.has(action.shortcut)) {
        this.logger.write(
          `error [Shortcuts] It is not possible to use the same hotkey "${action.shortcut}" for multiple actions.`,
        );
        duplicates.add(action.shortcut);
      } else {
        allShortcuts.add(action.shortcut);
      }
    }
    this.actions = actions.filter(
      (action) =>
        !duplicates.has(action.shortcut) ||
        action.action.type === "toggle-overlay",
    );

    this.gamepadCombos = parseGamepadCombos(
      this.actions.flatMap((entry) =>
        entry.gamepadCombo ? [entry.gamepadCombo] : [],
      ),
    );

    this.server.sendEventTo("broadcast", {
      name: "MAIN->CLIENT::injection-availability",
      payload: {
        kind: this.injector.kind,
        available: this.injector.available,
        stashScrollSupported: !isWaylandBackend(),
        altHideSupported: !isWaylandBackend(),
      },
    });
  }

  private register() {
    this.registerGamepadCombos();
    for (const entry of this.actions) {
      const isOk = globalShortcut.register(
        shortcutToElectron(entry.shortcut),
        () => {
          this.handleHotkey(entry);
        },
      );

      if (!isOk) {
        this.logger.write(
          `error [Shortcuts] Failed to register a shortcut "${entry.shortcut}". It is already registered by another application.`,
        );
      }

      if (entry.action.type === "test-only") {
        globalShortcut.unregister(shortcutToElectron(entry.shortcut));
      }
    }
  }

  /**
   * Fork: gamepad support. (Re)maps gamepad combinations for the current
   * actions; the adapter evaluates the current map on every poll, so a
   * rebind or clear takes effect immediately without stale registrations.
   */
  private registerGamepadCombos() {
    this.gamepadComboActions.clear();
    for (const entry of this.actions) {
      if (entry.gamepadCombo) {
        this.gamepadComboActions.set(entry.gamepadCombo, entry);
      }
    }
    this.gamepad.setCombos(this.gamepadCombos);
  }

  private handleHotkey(
    entry: ShortcutAction,
    trigger: "keyboard" | "gamepad" = "keyboard",
  ) {
    if (this.logKeys) {
      this.logger.write(`debug [Shortcuts] Action type: ${entry.action.type}`);
    }

    // These actions inject keystrokes into the focused window, so they only
    // make sense inside the game. Shortcuts are supposed to be unregistered
    // on game blur, but if that missed, the injected keys would otherwise
    // land in whatever app the user is in (file rename in Explorer, #1023).
    // Matches the guard in handleExternalShortcut; gamepad combos keep the
    // previous behavior.
    if (
      trigger === "keyboard" &&
      !this.poeWindow.isActive &&
      (entry.action.type === "copy-item" ||
        entry.action.type === "paste-in-chat" ||
        entry.action.type === "stash-search")
    ) {
      this.logger.write(
        `info [Shortcuts] Action "${entry.action.type}" fired while the game is not active, ignoring.`,
      );
      return;
    }

    // KWin shortcuts are consumed by the compositor, so on the Wayland
    // backend no keys are logically held when the action fires
    if (this.injector.kind === "libuiohook") {
      if (entry.keepModKeys) {
        const nonModKey = entry.shortcut
          .split(" + ")
          .filter((key) => !isModKey(key))[0];
        this.injector.keyToggle(UiohookKey[nonModKey as UiohookKeyT], "up");
      } else {
        entry.shortcut
          .split(" + ")
          .reverse()
          .forEach((key) => {
            this.injector.keyToggle(UiohookKey[key as UiohookKeyT], "up");
          });
      }
    }

    if (
      (entry.action.type === "copy-item" ||
        entry.action.type === "paste-in-chat" ||
        entry.action.type === "stash-search") &&
      !this.injector.available
    ) {
      this.logger.write(
        `error [Shortcuts] Action "${entry.action.type}" requires the input injection helper (ydotool), which is not available.`,
      );
      return;
    }

    if (entry.action.type === "toggle-overlay") {
      this.areaTracker.removeListeners();
      this.overlay.toggleActiveState();
    } else if (entry.action.type === "paste-in-chat") {
      typeInChat(entry.action.text, entry.action.send, this.clipboard);
    } else if (entry.action.type === "trigger-event") {
      this.server.sendEventTo("broadcast", {
        name: "MAIN->CLIENT::widget-action",
        payload: { target: entry.action.target },
      });
    } else if (entry.action.type === "stash-search") {
      stashSearch(entry.action.text, this.clipboard, this.overlay);
    } else if (entry.action.type === "copy-item") {
      const { action } = entry;
      // a pad-triggered copy means the user is reaching for the pad: the
      // overlay must become navigable regardless of recent mouse/keyboard use
      const gamepadTriggered = trigger === "gamepad";

      // screen.getCursorScreenPoint() is always {0,0} on Wayland; the KWin
      // bridge reports the real compositor cursor position
      const pressPosition =
        getKWinBridge()?.lastCursor ?? screen.getCursorScreenPoint();

      // The workaround token is published exactly once per attempt and
      // strictly before the copy keys are injected — `readItemText` does
      // not re-prepare. The game skips writing the clipboard while its
      // content is unchanged, so any post-injection write would clobber
      // the item text it just copied.
      void (async () => {
        try {
          await this.clipboard.prepareForItemRead();
        } catch {
          // a clipboard failure must not prevent the injection attempt
        }
        pressKeysToCopyItemText(
          entry.keepModKeys && this.injector.kind === "libuiohook"
            ? entry.shortcut.split(" + ").filter((key) => isModKey(key))
            : undefined,
          this.gameConfig.showModsKey,
        );
        this.clipboard
          .readItemText()
          .then((clipboard) => {
            this.areaTracker.removeListeners();
            this.server.sendEventTo("last-active", {
              name: "MAIN->CLIENT::item-text",
              payload: {
                target: action.target,
                clipboard,
                position: pressPosition,
                focusOverlay: Boolean(action.focusOverlay),
              },
            });
            if (
              action.focusOverlay &&
              (gamepadTriggered || this.overlay.wasUsedRecently)
            ) {
              this.overlay.assertOverlayActive();
            }
          })
          .catch(() => {});
      })();
    }
  }

  /**
   * Fork: gamepad support. Whether a completed combination's action is
   * suppressed for the current assembly: a reverse-order assembly (an action
   * key pressed before its modifier) already delivered the member button's
   * single-press action, so the combo action must not fire on top of it.
   */
  private comboActionSuppressed(name: string): boolean {
    const parsed = this.gamepadCombos.get(name);
    return (
      parsed !== undefined &&
      !comboActionFires(parsed, this.gamepadForwardState)
    );
  }

  /**
   * Fork: gamepad support. Forwards a raw gamepad button event to the
   * renderer while the overlay is interactive. An action key of a registered
   * combination is forwarded while its modifier is not held (it keeps its
   * overlay shortcut role) and suppressed while the chord is being assembled;
   * releases are always forwarded. During capture mode (settings window
   * shown) every button is forwarded, so the binding UI can record them.
   */
  private forwardGamepadButton(button: string, phase: "down" | "up") {
    if (!this.overlay.isInteractable) return;
    if (
      !isGamepadButtonForwarded(
        button,
        phase,
        this.gamepadForwardState,
        this.gamepadCombos,
        this.gamepadCapture,
      )
    ) {
      return;
    }

    // on-rig diagnosis: shows whether presses are forwarded at all and under
    // which device button names
    this.logger.write(
      `debug [Shortcuts] gamepad ${button} ${phase}${
        this.gamepadCapture ? " (capture)" : ""
      }`,
    );

    this.server.sendEventTo("broadcast", {
      name: "MAIN->CLIENT::gamepad-input",
      payload: { button, phase },
    });
  }

  /**
   * Fork: gamepad support. Forwards left-stick deflection (values in
   * [-1, 1]) to the renderer while the overlay is interactive; the
   * dead-zone is applied renderer-side from the config.
   */
  private forwardGamepadAxis(x: number, y: number) {
    if (!this.overlay.isInteractable) return;

    this.server.sendEventTo("broadcast", {
      name: "MAIN->CLIENT::gamepad-axis",
      payload: { x, y },
    });
  }

  /** Fork: gamepad support — capture mode follows the settings window. */
  private gamepadCaptureSubscription() {
    this.server.onEventAnyClient("OVERLAY->MAIN::gamepad-capture", (e) => {
      this.gamepadCapture = e.capture;
      // the settings window just opened: replay the current status so a
      // freshly opened page shows the live state, not only new transitions
      if (e.capture && this.gamepadStatus) {
        this.sendGamepadStatus(this.gamepadStatus);
      }
    });
  }

  private unregister() {
    globalShortcut.unregisterAll();
  }
}

function pressKeysToCopyItemText(
  pressedModKeys: string[] = [],
  showModsKey: string,
) {
  const injector = getInjector();
  let keys = mergeTwoHotkeys("Ctrl + C", showModsKey).split(" + ");
  keys = keys.filter((key) => key !== "C");
  if (process.platform !== "darwin") {
    // On non-Mac platforms, don't toggle keys that are already being pressed.
    //
    // For unknown reasons, we need to toggle pressed keys on Mac for advanced
    // mod descriptions to be copied. You can test this by setting the shortcut
    // to "Alt + any letter". They'll work with this line, but not if it's
    // commented out.
    keys = keys.filter((key) => !pressedModKeys.includes(key));
  }

  for (const key of keys) {
    injector.keyToggle(UiohookKey[key as UiohookKeyT], "down");
  }

  // finally press `C` to copy text
  injector.keyTap(UiohookKey.C);

  // Timeout to enforce release of keys
  // Game was dropping the release inputs for some reason
  setTimeout(() => {
    keys.reverse();
    for (const key of keys) {
      injector.keyToggle(UiohookKey[key as UiohookKeyT], "up");
    }
  }, 10);
}

function isStashArea(mouse: UiohookWheelEvent, poeWindow: GameWindow): boolean {
  if (
    !poeWindow.bounds ||
    mouse.x > poeWindow.bounds.x + poeWindow.uiSidebarWidth
  )
    return false;

  return (
    mouse.y > poeWindow.bounds.y + (poeWindow.bounds.height * 154) / 1600 &&
    mouse.y < poeWindow.bounds.y + (poeWindow.bounds.height * 1192) / 1600
  );
}

function eventToString(e: {
  keycode: number;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}) {
  const { ctrlKey, shiftKey, altKey } = e;

  let code = UiohookToName[e.keycode];
  if (!code) return "not_supported_key";

  if (code === "Shift" || code === "Alt" || code === "Ctrl") return code;

  if (ctrlKey && shiftKey && altKey) code = `Ctrl + Shift + Alt + ${code}`;
  else if (shiftKey && altKey) code = `Shift + Alt + ${code}`;
  else if (ctrlKey && shiftKey) code = `Ctrl + Shift + ${code}`;
  else if (ctrlKey && altKey) code = `Ctrl + Alt + ${code}`;
  else if (altKey) code = `Alt + ${code}`;
  else if (ctrlKey) code = `Ctrl + ${code}`;
  else if (shiftKey) code = `Shift + ${code}`;

  return code;
}

function shortcutToElectron(shortcut: string) {
  return shortcut
    .split(" + ")
    .map((k) => KeyToElectron[k as keyof typeof KeyToElectron])
    .join("+");
}
