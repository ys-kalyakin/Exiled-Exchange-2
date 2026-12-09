// Minimal ambient types for the ESM-only `gamepad-node` package (no bundled types).
// Only the API used by the fork's adapter is declared here.
declare module "gamepad-node" {
  import { EventEmitter } from "node:events";

  export interface GamepadButtonState {
    pressed: boolean;
    value: number;
  }

  export interface GamepadState {
    id: string;
    index: number;
    connected: boolean;
    buttons: GamepadButtonState[];
    axes: number[];
  }

  export interface SdlDevice {
    id: number;
    name: string;
    type?: "gamecontroller" | "joystick";
    guid?: string;
  }

  export interface Sdl {
    controller: { devices: SdlDevice[] };
    joystick: { devices: SdlDevice[] };
  }

  export class GamepadManager extends EventEmitter {
    constructor();
    getGamepads(): Array<GamepadState | undefined>;
    destroy(): void;
  }

  export function getSdl(): Sdl;
}
