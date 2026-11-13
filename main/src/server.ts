import { WebSocketServer, WebSocket } from "ws";
import { type AddressInfo } from "net";
import { createServer } from "http";
import { EventEmitter } from "events";
import * as fs from "fs";
import * as path from "path";
import { app } from "electron";
import { IpcEvent, IpcEventPayload, HostState } from "../../ipc/types";
import { ConfigStore } from "./host-files/ConfigStore";
import { addFileUploadRoutes } from "./host-files/file-uploads";
import type { AppUpdater } from "./AppUpdater";
import type { Logger } from "./RemoteLogger";

export const server = createServer();
const websocketServer = new WebSocketServer({ noServer: true });
let lastActiveClient: WebSocket;

addFileUploadRoutes(server);

if (!process.env.VITE_DEV_SERVER_URL) {
  server.addListener("request", (req, res) => {
    if (
      req.url?.startsWith("/config") ||
      req.url?.startsWith("/uploads") ||
      req.url?.startsWith("/proxy")
    )
      return;

    // only serve files inside the packaged renderer assets root: decode,
    // normalize and resolve against the root, so traversal attempts
    // ("..", absolute paths, encoded separators) get a 404
    const assetsRoot = path.resolve(__dirname);
    let decodedUrl: string;
    try {
      decodedUrl = decodeURIComponent(
        (req.url === "/" ? "/index.html" : req.url!).split("?")[0],
      );
    } catch {
      res.statusCode = 404;
      res.end();
      return;
    }
    // join first (URL paths start with "/" and path.resolve would treat
    // them as filesystem-absolute), then resolve + prefix-check
    const filePath = path.resolve(
      path.join(assetsRoot, path.normalize(decodedUrl)),
    );
    if (!filePath.startsWith(assetsRoot + path.sep)) {
      res.statusCode = 404;
      res.end();
      return;
    }
    switch (path.extname(filePath)) {
      case ".html":
        res.setHeader("content-type", "text/html");
        break;
      case ".js":
        res.setHeader("content-type", "text/javascript");
        break;
      case ".json":
        res.setHeader("content-type", "application/json");
        break;
      case ".svg":
        res.setHeader("content-type", "image/svg+xml");
        break;
    }

    const stream = fs.createReadStream(filePath);
    stream.on("error", () => {
      if (res.headersSent) {
        res.destroy();
      } else {
        res.statusCode = 404;
        res.end();
      }
    });
    stream.pipe(res);
  });
}

const evBus = new EventEmitter();
// set in startServer, used for log lines that must not throw when no client
// is connected
let hostLogger: Logger | undefined;

export function onEventAnyClient<Name extends IpcEvent["name"]>(
  name: Name,
  cb: (payload: IpcEventPayload<Name>) => void,
) {
  evBus.on(name, cb);
}

export function sendEventTo(
  target: "last-active" | "any" | "broadcast",
  event: IpcEvent,
) {
  const msg = JSON.stringify(event);
  if (target === "broadcast") {
    for (const client of websocketServer.clients) {
      client.send(msg);
    }
  } else {
    if (!lastActiveClient || lastActiveClient.readyState !== WebSocket.OPEN) {
      hostLogger?.write(
        "debug [server] no connected client, dropping send to last-active",
      );
      return;
    }
    lastActiveClient.send(msg);
  }
}

export interface ServerEvents {
  onEventAnyClient: typeof onEventAnyClient;
  sendEventTo: typeof sendEventTo;
}
export const eventPipe = {
  onEventAnyClient,
  sendEventTo,
};

server.on("upgrade", (req, socket, head) => {
  if (req.url !== "/events") {
    return req.destroy();
  }
  websocketServer.handleUpgrade(req, socket, head, (ws) => {
    websocketServer.emit("connection", ws, req);
  });
});

export async function startServer(
  appUpdater: AppUpdater,
  logger: Logger,
): Promise<number> {
  hostLogger = logger;
  const configStore = new ConfigStore(eventPipe);

  // renderer-side diagnostics (dataset validation, etc.) land in the host
  // log, which is copied by users in bug reports and shown in the overlay
  // log widget
  eventPipe.onEventAnyClient("CLIENT->MAIN::client-log", (e) => {
    logger.write(`${e.level} [client-log] ${e.message}`);
  });

  websocketServer.on("connection", (socket) => {
    lastActiveClient = socket;
    socket.on("message", (bytes) => {
      let event: IpcEvent;
      try {
        // eslint-disable-next-line @typescript-eslint/no-base-to-string
        event = JSON.parse(bytes.toString("utf-8")) as IpcEvent;
      } catch (err) {
        hostLogger?.write(
          `debug [server] dropped malformed WebSocket frame: ${
            err instanceof Error ? err.message : err
          }`,
        );
        return;
      }
      if (typeof event?.name !== "string" || !event.name.includes("->")) {
        hostLogger?.write(
          "debug [server] dropped WebSocket frame with invalid event name",
        );
        return;
      }
      if (event.name === "CLIENT->MAIN::used-recently") {
        lastActiveClient = socket;
      }
      evBus.emit(event.name, event.payload);
    });
    socket.on("close", () => {
      const clients = websocketServer.clients;
      if (clients.size === 1) {
        lastActiveClient = clients.values().next().value!;
        evBus.emit("CLIENT->MAIN::used-recently", { isOverlay: true });
      }
    });
    sendEventTo("last-active", {
      name: "MAIN->CLIENT::log-entry",
      payload: { message: logger.history },
    });
  });

  server.addListener("request", async (req, res) => {
    if (req.url === "/config") {
      res.setHeader("content-type", "application/json");
      const resBody: HostState = {
        version: app.getVersion(),
        updater: appUpdater.info,
        contents: await configStore.load(),
      };
      res.end(JSON.stringify(resBody));
    }
  });

  let port = process.env.VITE_DEV_SERVER_URL ? 8584 : 0;
  let host = "127.0.0.1";
  // --listen=[host][:port]
  const listenOpt = process.argv.find((arg) => arg.startsWith("--listen"));
  if (listenOpt) {
    const [hostArg, portArg] = listenOpt.split("=")[1].split(":");
    if (hostArg) host = hostArg;
    if (portArg) port = parseInt(portArg, 10);
  }

  return await new Promise((resolve, reject) => {
    server
      .listen({ port, host })
      .once("error", reject)
      .once("listening", () => {
        resolve((server.address() as AddressInfo).port);
      });
  });
}
