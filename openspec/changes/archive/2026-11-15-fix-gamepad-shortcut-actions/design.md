# Design

## Context

See proposal.md — Why. The action dispatch chain is otherwise sound: `main/src/shortcuts/Shortcuts.ts` forwards every non-combo button while the overlay is interactive, `renderer/src/web/overlay/gamepad/` maps X/Y/LB to action intents and routes them to the topmost scope, and `PriceCheckWindow.vue` registers a `runAction` that delegates to the `CheckedItem.vue` component through the `checkedItem` shallowRef. The chain is severed exactly once: the string template ref `ref="checkedItem"` (`PriceCheckWindow.vue:92`) never populates the shallowRef because `checkedItem` is absent from the setup return object (`PriceCheckWindow.vue:488-506`). In Vue 3.2.37 (the pinned renderer dependency), a string ref is stored in `setupState[name]` only when `hasOwn(setupState, name)` (`@vue/runtime-core` `setRef`); otherwise the instance lands in `instance.refs` and the shallowRef stays `null`. The optional chaining in `runAction` (`checkedItem.value?.execSearch()`) turns this into a silent no-op that even reports the action as consumed (`return true`).

The same binding pattern works for `iframeEl` (webview ref) because that name IS returned from setup — `checkedItem` was simply forgotten when the fork block was added (`f5971bb4`).

## Goals / Non-Goals

**Goals:**
- Make X/Y/LB shortcut actions actually run in the price check window, matching the hint bar and the `gamepad-navigation` "Shortcut button actions" requirement.
- Prevent recurrence of the same silent-no-op class in this wiring (documentation of the binding contract).

**Non-Goals:**
- No changes to the intent layer, button map, settings UI, or `doSearch` semantics (the latter is owned by the separate `debounce-price-check-search` change, whose manual re-search path this fix enables).
- No migration of `PriceCheckWindow.vue` to `<script setup>` and no test-harness investment in mounting it.

## Decisions

**D1: Fix by returning `checkedItem` from setup (string ref + setup-state binding).**
Add `checkedItem` to the setup return object next to the bindings it already sits beside, with a short comment stating that the string ref `ref="checkedItem"` resolves against the setup return, so the name must stay returned or the gamepad actions silently die.

*Alternatives considered:*
- *Function ref in the template* (`:ref="(el) => { checkedItem.value = el as ... }"`): removes the setupState dependency, but needs a cast through the component public instance into the narrow `execSearch/selectNextPreset/makeTradeLink` interface, and diverges from the file's own idiom (`iframeEl` string ref + return). More churn in a shared-with-upstream template for no behavioral gain.
- *`useTemplateRef()`*: the Vue 3.5 API; the renderer is pinned to Vue 3.2.37 — unavailable.
- *Component migration to `<script setup>`*: makes the bug class disappear project-wide but is an invasive refactor of an upstream-shared file — disproportionate for a one-line defect.

**D2: Acceptance verification is on-rig, not unit.**
Mounting `PriceCheckWindow.vue` in vitest would require mocking the main-process IPC surface (`MainProcess.onEvent`, leagues, config) — a harness investment out of proportion to a one-line fix, and the wiring after D1 is type-visible only through the returned binding, which `vue-tsc` cannot cross-check against the string ref. The existing colocated tests in `overlay/gamepad/navigation.ts` already pin the dispatch half (action intent → topmost scope's `runAction`); the ref binding half is verified manually against the spec scenarios: X on a freshly shown window, X after a filter change reset, Y toggle, LB preset.

## Risks / Trade-offs

- [Regression recurrence: a future edit drops `checkedItem` from the return list again and the actions silently die] → the load-bearing comment at the binding, plus the spec scenario "X executes Search" as the on-rig checklist item when touching this file.
- [The fix also re-enables Y (browser) and LB (preset), which the user has not yet reported as broken] → they were broken by the same null ref; re-enabling them matches the already-specced behavior, so this is a correction, not a scope expansion.
- [Interaction with `debounce-price-check-search`] → none: that change keeps the manual re-search immediate, and X's `execSearch` is exactly the manual path.
- [On-rig finding (2026-11-14): the null ref was only the second blocker in the chain] → on-rig diagnosis showed the user's config bound the item-check widget to the gamepad combo "R3 + X", and `Shortcuts.forwardGamepadButton` silently drops any button that participates in a registered combo (`gamepadComboButtons` guard), so X never reached the renderer at all until the combo was rebound. That guard is by design (combo members have their own semantics), but nothing surfaces the conflict between configurable widget combos and the fixed shortcut buttons: the hint bar keeps advertising "X — Search" while the button is swallowed. Surfacing this conflict (settings warning or hint-bar awareness) is a separate follow-up change; this change only fixes the renderer-side ref binding.

## Migration Plan

No data or config migration. Single renderer file edit; rollback is reverting the one line.

## Open Questions

(none)
