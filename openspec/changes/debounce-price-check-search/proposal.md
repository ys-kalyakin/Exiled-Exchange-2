# Proposal

## Why

Every trade-filter change in an opened price check immediately fires a live trade API request: `CheckedItem.vue` watches `[props.item, JSON.stringify(itemFilters.value.trade)]` and sets `doSearch` on each change (`renderer/src/web/price-check/CheckedItem.vue:274-289`) with no debounce. Scrubbing a stat-roll slider issues a request per tick. The trade site's rate budget is shared with the game client and protected by `RateLimiter` — so the hammering turns into queued latency the user sees as a slow, flickering result list, and in the worst case exhausted budget. The same component also deep-watches the whole `ParsedItem` (three of the repo's seven deep watchers live here), re-running preset generation on any nested mutation.

## What Changes

- **Debounced automatic re-search**: rapid successive trade-filter changes coalesce into one trade query issued after a short debounce (a few hundred ms); a manual re-search stays immediate.
- **No redundant searches**: the automatic re-search skips when the serialized trade filters and the item are unchanged since the last search (the `JSON.stringify` watcher currently re-fires on unrelated reactive updates).
- **Targeted watcher tuning**: the deep watch on `ParsedItem` in `CheckedItem.vue` is narrowed so preset regeneration runs on real item mutations, not on unrelated deep triggers — observable only as reduced CPU/work; behavior of presets is unchanged.

Out of scope: auto-refresh of stale results, restructuring `CheckedItem.vue` state management, changes to the rate limiter itself, bulk exchange flow.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `price-check`: filter-driven re-search of trade listings is debounced — rapid successive filter changes issue at most one trade query after the user stops; manual re-search stays immediate.

## Impact

- Files: `renderer/src/web/price-check/CheckedItem.vue` (watchers + debounce), possibly a small composable for the debounce.
- **Upstream mergeability**: `CheckedItem.vue` is shared with upstream; the diff is localized to watcher definitions and stays in upstream formatting. Behavior is a strict improvement upstream would plausibly accept; risk of semantic merge conflicts is low.
- **Gamepad feature**: unaffected — the gamepad "search" intent triggers the manual re-search path, which stays immediate.
- **Linux (X11/Wayland)**: unaffected; the rate-budget relief benefits all platforms equally.
