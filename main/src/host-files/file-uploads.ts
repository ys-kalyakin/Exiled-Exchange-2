import path from "path";
import crypto from "crypto";
import fs from "fs";
import { app } from "electron";
import type { Server } from "http";

export function addFileUploadRoutes(server: Server) {
  const uploadsPath = path.join(app.getPath("userData"), "apt-data", "files");

  server.addListener("request", (req, res) => {
    if (req.method !== "GET" || !req.url?.startsWith("/uploads/")) return;

    // same root confinement as the static route: decode, normalize and
    // resolve against the uploads root, traversal attempts get a 404
    let decodedUrl: string;
    try {
      decodedUrl = decodeURIComponent(
        req.url.slice("/uploads/".length).split("?")[0],
      );
    } catch {
      res.statusCode = 404;
      res.end();
      return;
    }
    // join first, then resolve + prefix-check (a decoded absolute path
    // would otherwise replace the root in path.resolve)
    const resolved = path.resolve(
      path.join(uploadsPath, path.normalize(decodedUrl)),
    );
    if (!resolved.startsWith(uploadsPath + path.sep)) {
      res.statusCode = 404;
      res.end();
      return;
    }

    const stream = fs.createReadStream(resolved);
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

  server.addListener("request", (req, res) => {
    if (req.method !== "POST" || !req.url?.startsWith("/uploads/")) return;

    let contents = Buffer.alloc(0);
    req.on("data", (chunk) => {
      if (contents.length > 16_000_000) {
        return req.destroy();
      }
      contents = Buffer.concat([contents, chunk]);
    });
    req.once("end", () => {
      const hash = crypto.createHash("md5").update(contents).digest("hex");
      const filename = `${hash}${path.extname(req.url!)}`;

      fs.mkdirSync(uploadsPath, { recursive: true });
      fs.writeFileSync(path.join(uploadsPath, filename), contents);

      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ name: filename }));
    });
  });
}
