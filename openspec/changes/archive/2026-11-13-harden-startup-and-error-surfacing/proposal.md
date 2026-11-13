# Proposal

## Why

The app has P0 failure modes that fail silently or insecurely: one thrown error in the startup chain leaves the app half-initialized (tray alive, no server, no shortcuts, no overlay) with only an unhandled-rejection log line; the local server serves files outside its roots; config migration crashes on unusual configs so the overlay never boots; the updater reports `error` with the cause discarded; Alt-hide overlay visibility silently dies when the native hook is not running; and shipped-dataset inconsistencies are swallowed by a `console.log`. Every one of these turns into a "nothing happens" bug report that is undiagnosable from the log.

## What Changes

- **Startup step isolation** (`main/src/main.ts`): each startup step (shortcuts creation, KWin bridge start, local server start, overlay page load) runs guarded and independently — a failed step is logged with its cause and the remaining steps still run, instead of one `unhandledRejection` aborting the chain.
- **Gamepad init degradation** (`main/src/shortcuts/Shortcuts.ts`): a `gamepad.start()` failure (missing udev permissions, HID open failure — common on Linux) no longer aborts startup; keyboard shortcuts, server and overlay keep working, the failure is logged.
- **KWin bridge start degradation** (`main/src/main.ts`): a failed `kwinBridge.start()` (DBus/compositor errors) no longer aborts the rest of startup on Wayland.
- **Local server path hardening** (`main/src/server.ts`, `main/src/host-files/file-uploads.ts`): static and `/uploads` file routes only serve files inside their intended roots; traversal attempts (`..`, absolute paths, encoded separators) are rejected; sends to `last-active` with no connected client and malformed WebSocket frames are dropped safely instead of throwing.
- **Config migration robustness** (`renderer/src/web/Config.ts`): `upgradeConfig` no longer throws when a saved config lacks an expected widget type or field — steps apply only to present targets, and a migration failure falls back to a fresh default config with the incident logged, so the overlay always boots.
- **Updater diagnostics** (`main/src/AppUpdater.ts`, `ipc/types.ts`): the `error` update state carries the failure message (new optional field) and the error is written to the host log; `update-and-restart` quits and installs only when an update was actually downloaded.
- **Alt-hide visibility fixed** (`main/src/shortcuts/Shortcuts.ts`, `main/src/windowing/OverlayVisibility.ts`): the overlay Alt-hold hiding counts as a native-input-hook consumer, so it works even when stash scrolling and key logging are disabled; on backends without global input capture it is reported unsupported instead of silently absent.
- **Dataset validation surfaced** (`renderer/src/assets/data/index.ts`): missing delayed stat references in shipped datasets are reported through the host log and a user-visible notice, not only the dev console.

Out of scope: FileWriter/GameLogWatcher IO hardening, Logger history cap, the 1 s Linux startup delay, updater packaging for Linux, gamepad device selection/profiles, on-screen keyboard, per-widget geometry extraction, theme consolidation.

## Capabilities

### New Capabilities

- `app-lifecycle`: resilience and degradation of the main-process startup sequence (main/src/main.ts) — independent guarded startup steps, degraded modes for gamepad and KWin bridge failures, and logged causes.

### Modified Capabilities

- `host-ipc`: file routes restricted to their roots (path traversal rejected); safe handling of `last-active` sends without clients and malformed WebSocket frames.
- `shortcut-hotkeys`: native input hook lifecycle — Alt-hide visibility joins the hook consumers; unsupported backends are reported.
- `overlay-windowing`: documented Alt-hold overlay hiding behavior (previously unspecified, broken without the hook).
- `config-system`: migration robustness — no throw on missing targets, default-config fallback on migration failure.
- `app-update`: `error` state carries a message and is logged; `update-and-restart` guarded by download state.
- `data-pipeline`: shipped-dataset validation failures surfaced to log and user, not only the console.

## Impact

- Files: `main/src/main.ts`, `main/src/server.ts`, `main/src/host-files/file-uploads.ts`, `main/src/AppUpdater.ts`, `main/src/shortcuts/Shortcuts.ts`, `main/src/windowing/OverlayVisibility.ts`, `ipc/types.ts`, `renderer/src/web/Config.ts`, `renderer/src/assets/data/index.ts`, plus small renderer additions for the dataset notice and hotkeys-UI unsupported flags.
- **Upstream mergeability**: all touched files except `OverlayVisibility.ts`/`Shortcuts.ts` hook-state logic are shared with upstream. Edits are localized, keep upstream formatting, and are fixes upstream would plausibly accept; the only contract change (`UpdateInfo` error state gains an optional `message`) is additive and mergeable.
- **Gamepad feature**: positively affected — gamepad init failure now degrades to keyboard-only instead of aborting startup; combo registration behavior unchanged.
- **Linux (X11/Wayland)**: directly improved — KWin bridge start failure no longer bricks the startup chain; gamepad udev failures degrade visibly; the Wayland hook-unavailable case gains an explicit unsupported report.
