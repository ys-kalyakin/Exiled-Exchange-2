# Design

## Context

See proposal.md — Why. Today `Shortcuts.ts` keeps a flat `gamepadComboButtons` set (every button of every registered combination, `Shortcuts.ts:395-399`) and `forwardGamepadButton` drops any member (`Shortcuts.ts:603`). The drop exists to prevent a real ambiguity: gamepad-io emits each member's `DOWN` immediately, so when a chord like `R3 + X` is assembled, an unfiltered X press would both deliver the overlay action (search) and complete the chord (item-check). But the blanket drop breaks the overlay role entirely and silently, while the hint bar and settings give no feedback. The fork's combinations are consistently written modifier-first (`R3 + RT`, `L3 + RT`, `L3 + LT`, `R3 + X`) — the modifier is a stick-click without its own overlay role — and the settings recorder stores buttons in press order.

## Goals / Non-Goals

**Goals:**
- Shortcut buttons work as overlay actions whenever their modifier is not held, with zero added latency.
- Combinations keep firing when assembled the natural way (modifier first).
- Every press results in exactly one deterministic action; no double triggers, no timers.
- Renderer stays untouched (hint bar becomes truthful automatically).

**Non-Goals:**
- Order-agnostic chords (an action-key-first assembly deliberately yields the single action, not the chord).
- Warning/auto-resolution UI for conflicts (unnecessary once both roles coexist).
- Changes to `gamepad-io`, the combo recording flow, or the renderer intent layer.

## Decisions

**D1: Arbitration lives in main, at forwarding time.**
`forwardGamepadButton` replaces the flat set guard with a predicate over live chord state: parse registered combinations into `{ combo, modifier, actionKeys }` (split on `" + "`, first button is the modifier — the recorder's press order), track currently held buttons and a monotonically increasing press sequence, and forward a button unless it is an action key of a combination whose modifier is currently held. Modifier-only buttons (R3/L3) pressed alone are forwarded but map to no renderer intent (`GAMEPAD_BUTTON_INTENTS` has no entries for them), so behavior for them is unchanged. UP phases are always forwarded (the renderer treats a stray `up` as a no-op hold release; today combo members' UPs are dropped, and forwarding them is harmless and simpler).

*Alternatives considered:*
- *Fire-on-release / timeout disambiguation*: order-agnostic, but adds timers and changes activation semantics from press to release for chord-member buttons — heavier and harder to debug; the modifier-first gesture is already the physical norm for stick-click chords.
- *Renderer-side filtering*: the renderer cannot know main-side held state without new events — moves complexity instead of removing it.
- *Keep dedicated buttons + warning UI*: does not satisfy the requirement that both roles work.

**D2: Reverse-order suppression via press sequence.**
Every `DOWN` records `pressSeq[button] = ++counter` before the forwarding decision. The `COMBO_DOWN` handler fires the combo action only if every action key's latest press came after the modifier's latest press; otherwise the single-press delivery already ran and the combo action (and its `COMBO_UP` copy-item pin special-case) is skipped for that assembly. Re-pressing the action key while the modifier stays held updates its sequence, so repeat chords keep firing.

**D3: Extract the decision into a pure, unit-tested module.**
The arbitration (parsing, predicate, reverse-order check) goes into `main/src/shortcuts/gamepad-forward.ts` as a pure state machine fed by the events Shortcuts already receives; `Shortcuts.ts` keeps only the wiring. Main has no test runner today, so the change adds a minimal `vitest` setup to `main` (devDependency, `"test": "vitest"` script, colocated `import.meta.vitest` tests like the renderer uses). If `tsc --noemit` chokes on the vitest global types, the test file gets an explicit `/// <reference types="vitest" />` — resolved at apply time.

## Risks / Trade-offs

- [Reverse-order assembly fires the single action instead of the chord] → documented, deterministic behavior; the modifier-first gesture is the natural way to press stick-click chords, and the alternative (timers) costs latency on every shortcut press.
- [A user writes a combo string with the action key listed first ("X + R3")] → the first-listed button becomes the modifier and R3 the action key; the chord still works (R3-first assembly), only the "which press is the single action" attribution flips. The settings recorder stores press order, so the string always reflects how the user pressed it.
- [Presses inside one HID report share a sequence boundary] → degenerate simultaneous presses resolve to one deterministic outcome (either both delivered or chord wins by report order); not distinguishable physically anyway.
- [New vitest setup in main] → devDependency-only; `check-types`/`lint` must stay green (task covers it); no runtime impact.

## Migration Plan

No config or data migration; combos in existing configs keep working as-is. Rollback is reverting the `Shortcuts.ts` wiring to the flat set guard.

## Open Questions

(none)
