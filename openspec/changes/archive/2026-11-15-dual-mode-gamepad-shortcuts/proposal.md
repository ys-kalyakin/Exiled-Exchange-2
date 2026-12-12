# Proposal

## Why

A gamepad button that participates in any registered widget combination is silently dropped by `forwardGamepadButton` (`gamepadComboButtons` guard, `main/src/shortcuts/Shortcuts.ts:600-617`) and never reaches the overlay renderer. The hint bar (`renderer/src/web/overlay/gamepad/InputHints.vue`) keeps advertising that button's shortcut action from the renderer `buttonIntents` config, and the settings hotkeys UI allows binding combos to the same buttons without any warning — so binding, for example, the item-check widget to `R3 + X` silently kills the price-check "X — Search" action while the UI still promises it. The user needs buttons to work both as combo members and as overlay shortcut buttons without either role breaking the other.

## What Changes

- Replace the blanket "combo participants are never forwarded" rule in `Shortcuts.ts` with **modifier-first arbitration**, making shortcut buttons genuinely dual-mode:
  - Parse each registered combination ("R3 + X") into its modifier (first listed button) and action keys (the rest). The fork's combos already follow this convention (`R3 + RT`, `L3 + RT`, `L3 + LT`, `R3 + X`), and the settings recorder stores press order.
  - An action key is forwarded to the renderer while its modifier is NOT held (X alone → search, instantly on press) and suppressed while the modifier IS held (the chord is being assembled; the combo action fires instead).
  - Modifier-only buttons (R3/L3 by default) keep behaving as today when their own role is just "modifier": pressed alone they are forwarded but map to no intent, so nothing changes for them.
  - A combination's action fires only when assembled modifier-first; if an action key was pressed BEFORE its modifier (reverse order), the single-press action was already delivered and the combo action is suppressed for that assembly — every press does exactly one deterministic thing, with no latency and no timers.
- Renderer and hint bar are NOT changed: they become honest automatically, because combo-member shortcut buttons now actually arrive and work.
- Out of scope: order-agnostic disambiguation (fire-on-release/timeout design), warning UI in the settings, auto-unmapping of conflicting buttons, changes to `gamepad-io` itself, changes to the combo recording flow.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `gamepad-navigation`: the "Gamepad event forwarding while overlay is active" requirement changes — combo participant buttons are no longer blanket-dropped; the forwarding rule becomes modifier-first arbitration (action keys forwarded while their modifier is not held; combo action suppressed on reverse-order assembly).

## Impact

- Main process only: `main/src/shortcuts/Shortcuts.ts` (combo parsing, held-button/press-order tracking, forwarding predicate, COMBO_DOWN/COMBO_UP reverse-order suppression) plus a small pure arbitration module with unit tests; `main/package.json` gains a minimal `vitest` setup (devDependency + `test` script) since main has no test runner today.
- Renderer: unchanged — no code, no config schema, no i18n changes.
- **Upstream mergeability**: `Shortcuts.ts` gamepad blocks are fork-specific (`gamepad-io` integration does not exist upstream); the new logic stays inside those blocks. No upstream files are reformatted.
- **Gamepad feature**: this is a behavior improvement of the fork's gamepad feature; combinations (price check `R3 + RT`, locked price check `L3 + RT`, item-check `L3 + LT`) keep working exactly as before when assembled modifier-first, which is the natural way to press them.
- **Linux (X11/Wayland)**: unaffected — pure input-routing logic, no platform code.
