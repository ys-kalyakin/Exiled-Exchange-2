# Proposal

## Why

The price check window's hint bar advertises the gamepad shortcut buttons — "X — Search", "Y — Browser", "LB — Preset" (`renderer/src/web/overlay/gamepad/InputHints.vue` + `hints.ts`) — and the navigation layer dispatches the matching action intents (`navigation.ts:103-112` → `PriceCheckWindow.vue` `runAction`). But the actions never run: `runAction` reads the `checkedItem` shallowRef (`PriceCheckWindow.vue:421`), whose binding relies on the string template ref `ref="checkedItem"` (`PriceCheckWindow.vue:92`), and `checkedItem` is missing from the setup return object (`PriceCheckWindow.vue:488-506`). Vue 3.2 string refs resolve against the setup state only when the name is present in it (`hasOwn(setupState, ref)`; otherwise the instance lands in `instance.refs` and the shallowRef stays `null`), so `checkedItem.value` is always `null` and every shortcut action silently no-ops while A/B/d-pad/RB work. The hint bar therefore promises behavior that does not exist. The in-flight `debounce-price-check-search` change already assumes the gamepad "search" intent drives the manual re-search path, so this must be fixed before that lands.

## What Changes

- Return the `checkedItem` binding from the setup function of `PriceCheckWindow.vue` (one line, plus a comment explaining why the return is load-bearing) so the string ref binds and the existing `runAction` wiring reaches `CheckedItem.vue`'s exposed `execSearch()` / `selectNextPreset()` / `makeTradeLink()`.
- Sharpen the `gamepad-navigation` "Shortcut button actions" requirement with a scenario pinning that X runs the search from the exact state the user reported: the window just shown (or after filter changes reset the search), no navigation focus engaged, no mouse click.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `gamepad-navigation`: the "Shortcut button actions" requirement gains an explicit scenario that X executes the price check Search in every state where the mouse-only Search button is available (initial no-results state and after a filter change reset the search) — the behavior was already required but silently broken by the missing ref binding.

## Impact

- Renderer only: `renderer/src/web/price-check/PriceCheckWindow.vue` (setup return object). No main-process, dataParser, or config changes.
- **Upstream mergeability**: `PriceCheckWindow.vue` is shared with upstream, but `ref="checkedItem"`, the `checkedItem` shallowRef and the whole `useGamepadNavScope` block are fork-specific (added in `f5971bb4`); the fix adds one entry to the fork's own setup return list. Upstream merge risk: none beyond the existing divergence.
- **Gamepad feature**: this fixes the gamepad shortcut-button feature itself; after the fix X/Y/LB behave as the hint bar and the spec already advertise. No other gamepad behavior is touched.
- **Linux (X11/Wayland)**: unaffected — pure renderer logic, no platform code.
- **Out of scope**: rebinding UI changes, on-screen keyboard, action auto-repeat, changes to `doSearch` semantics (covered by `debounce-price-check-search`), and any behavior change for buttons already working (A, B, d-pad, RB).
