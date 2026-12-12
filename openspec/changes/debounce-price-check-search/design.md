# Design

## Context

`CheckedItem.vue` (`renderer/src/web/price-check/CheckedItem.vue`) drives the live trade query: a watcher on `[props.item, JSON.stringify(itemFilters.value.trade)]` sets `doSearch = true` (`:274-289`), a deep `{ immediate: true, deep: true }` watch on the whole `ParsedItem` re-runs `createPresets` on any nested mutation (`:158-220`), and two more watchers deep-watch `[item, doSearch, itemStats, itemFilters]` (`:259-272`). The trade API layer (`trade-api.ts`) is shallow-ref based with manual batching — the hammering is purely trigger-side.

## Goals / Non-Goals

**Goals:**
- One trade query per burst of filter edits, issued after the burst ends.
- No re-search when nothing relevant changed.
- Fewer `createPresets` runs without changing preset behavior.

**Non-Goals:**
- Restructuring `CheckedItem.vue` state, stale-result auto-refresh, rate-limiter changes, bulk exchange flow.

## Decisions

1. **Debounce the trigger, not the API layer.** The auto-search watcher sets a pending-search flag through a small debounce helper (~400 ms, one trailing call); the pending search is cancelled when an explicit re-search runs (immediate) or the item is replaced. A tiny composable (`useDebouncedTrigger` or equivalent) holds the timer so the logic is unit-testable in `renderer/specs/`. Alternative — debouncing inside `trade-api.ts` — rejected: it would silently reshape timing for all callers (bulk, fetch-more) and hide the policy away from the UI that owns it.
2. **Redundancy guard via a search signature.** Before running a debounced search, compare a signature — serialized trade filters + the item's raw text — against the signature of the last executed search; equal signature skips the query. This kills re-fires from unrelated reactive updates that today share the `JSON.stringify` dependency.
3. **Preset regeneration guard instead of de-deep-watching.** Keep the deep watch shape (safe against any nested mutation path, including the item editor and unidentified-resolver flows) but guard `createPresets` with a signature of its inputs (parsed filters + item raw text), skipping regeneration when unchanged. Replacing the deep watch with shallow/rawText-only watching is the cleaner end state but risks missing a nested mutation path the augment/editor flows rely on; the guard achieves the perf goal with zero behavior risk. A follow-up can revisit.
4. **Debounce window stays fixed, not configurable.** 400 ms is below human "stopped editing" perception thresholds for this UI and matches the gamepad auto-repeat cadence; a setting would be config-surface without a demonstrated need.

## Risks / Trade-offs

- [Users perceive the debounce as lag on single edits] → Single edits still search after ≤400 ms; the explicit re-search path stays immediate; the window is a constant easy to tune.
- [Signature misses a real dependency] → The signature covers exactly the fields the query is built from (trade filters + raw text); item replacement changes raw text or identity by construction.
- [Upstream merge friction in `CheckedItem.vue`] → Watcher blocks are rewritten in place in upstream formatting; logic is localized and upstream-plausible.

## Migration Plan

No config or data changes. Rollback is a plain revert.

## Open Questions

None material.
