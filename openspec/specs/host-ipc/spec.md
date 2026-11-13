# host-ipc Specification

## Purpose
The bridge between the Electron main process ("host") and the renderer clients: a local HTTP + WebSocket server (`main/src/server.ts`) carrying the typed event union from `ipc/types.ts`, plus static asset and file-upload routes.

## Requirements

### Requirement: Local server hosting the renderer
The main process SHALL serve the renderer over a local HTTP server (static assets in production, Vite dev server URL in development) and a WebSocket endpoint on the same port; file upload routes SHALL be mounted under `/uploads`. File routes SHALL only serve files inside their intended roots — the packaged renderer assets directory for static routes and the uploads directory for `/uploads` — and SHALL reject requests resolving outside their root (path traversal, absolute paths, encoded separators).

#### Scenario: Renderer connects
- **WHEN** the overlay renderer window loads
- **THEN** it connects to the host over WebSocket and receives host state and config

#### Scenario: Path traversal rejected
- **WHEN** a request targets a file outside the route root (for example `/uploads/../config.json` or an encoded `..%2f` sequence)
- **THEN** the server responds with an error status and no file content outside the root is served

#### Scenario: Missing static or upload file
- **WHEN** a file route names a file that does not exist inside its root
- **THEN** the server responds with an error status instead of hanging the response or raising an unhandled stream error

### Requirement: Typed event union
All host↔client messages SHALL use the `IpcEvent` union (`ipc/types.ts`) — event `name` plus typed `payload` — so both sides are type-checked against the same contract.

#### Scenario: Unknown event name
- **WHEN** a side emits an event not present in the union
- **THEN** TypeScript compilation fails

### Requirement: Broadcast and last-active routing
The server SHALL support sending to all clients (`broadcast`) and to the most recently active client (`last-active`, e.g. for item-text results); client connection changes SHALL update the last-active target. A send to `last-active` with no connected client SHALL be dropped without throwing; incoming WebSocket frames that are not valid JSON SHALL be dropped and logged without killing the connection or the host.

#### Scenario: Copy item with two overlay clients
- **WHEN** an `item-text` event is sent to `last-active`
- **THEN** only the most recently active renderer client receives it

#### Scenario: Send with no clients connected
- **WHEN** an event is sent to `last-active` while no renderer client is connected
- **THEN** the send is dropped without throwing and the host keeps serving

#### Scenario: Malformed WebSocket frame
- **WHEN** a client sends a frame that is not valid JSON
- **THEN** the frame is dropped with a log line and the client connection stays usable

### Requirement: User actions from the renderer
The host SHALL accept `CLIENT->MAIN::user-action` events (e.g. `stash-search`) from renderer widgets and execute the corresponding main-process flow.

#### Scenario: Stash search widget action
- **WHEN** the renderer sends `user-action` with `action: "stash-search"`
- **THEN** the main process performs the stash search with the given text
