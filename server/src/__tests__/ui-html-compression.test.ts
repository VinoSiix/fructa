import express from "express";
import { createServer, request as httpRequest, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { uiHtmlCompression } from "../middleware/api-compression.js";

type RawResponse = {
  statusCode: number;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
};

const openServers: Server[] = [];

afterEach(async () => {
  await Promise.all(openServers.splice(0).map((server) => {
    const closed = Promise.withResolvers<void>();
    server.close((err) => err ? closed.reject(err) : closed.resolve());
    return closed.promise;
  }));
});

const htmlShell = `<!doctype html><html><head><title>Fructa</title></head><body>${"<p>shell</p>".repeat(300)}</body></html>`;

function buildApp() {
  const app = express();
  const ui = express.Router();
  ui.use(uiHtmlCompression());
  ui.get("/root", (_req, res) => {
    res.type("html").set("Cache-Control", "no-cache").send(htmlShell);
  });
  ui.get("/fallback", (_req, res) => {
    res.status(200).set("Content-Type", "text/html").set("Cache-Control", "no-cache").end(htmlShell);
  });
  ui.get("/small", (_req, res) => {
    res.type("html").end("<html><body>ok</body></html>");
  });
  ui.get("/asset.js", (_req, res) => {
    res.type("application/javascript").send(`export const data = ${JSON.stringify("x".repeat(4000))};`);
  });
  app.use(ui);
  return app;
}

async function requestRaw(app: express.Express, path: string, headers: Record<string, string> = {}, method = "GET"): Promise<RawResponse> {
  const server = createServer(app);
  openServers.push(server);

  const listening = Promise.withResolvers<void>();
  server.listen(0, "127.0.0.1", listening.resolve);
  await listening.promise;
  const address = server.address() as AddressInfo;

  const response = Promise.withResolvers<RawResponse>();
  const req = httpRequest({
    host: "127.0.0.1",
    port: address.port,
    path,
    headers,
    method,
  }, (res) => {
    const chunks: Buffer[] = [];
    res.on("data", (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    res.on("end", () => {
      response.resolve({
        statusCode: res.statusCode ?? 0,
        headers: res.headers,
        body: Buffer.concat(chunks),
      });
    });
  });
  req.on("error", response.reject);
  req.end();
  return await response.promise;
}

describe("UI HTML response compression", () => {
  it.each([
    ["/root", "br"],
    ["/root", "gzip"],
    ["/fallback", "br"],
    ["/fallback", "gzip"],
  ] as const)("compresses %s with %s while preserving the HTML and cache headers", async (path, encoding) => {
    const res = await requestRaw(buildApp(), path, { "Accept-Encoding": encoding });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-encoding"]).toBe(encoding);
    expect(res.headers.vary).toContain("Accept-Encoding");
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.headers["cache-control"]).toBe("no-cache");
    expect(Number(res.headers["content-length"])).toBe(res.body.length);
    expect(res.body.length).toBeLessThan(Buffer.byteLength(htmlShell) / 2);
    const decoded = encoding === "br" ? brotliDecompressSync(res.body) : gunzipSync(res.body);
    expect(decoded.toString("utf8")).toBe(htmlShell);
  });

  it("negotiates encodings with the same q-value policy as API compression", async () => {
    const app = buildApp();
    const preferred = await requestRaw(app, "/root", { "Accept-Encoding": "gzip;q=1.0, br;q=0.5" });
    expect(preferred.headers["content-encoding"]).toBe("gzip");
    const refused = await requestRaw(app, "/root", { "Accept-Encoding": "br;q=0, gzip" });
    expect(refused.headers["content-encoding"]).toBe("gzip");
  });

  it("keeps identity responses, small HTML, non-HTML assets, and HEAD uncompressed", async () => {
    const app = buildApp();
    const identity = await requestRaw(app, "/root", { "Accept-Encoding": "identity" });
    expect(identity.headers["content-encoding"]).toBeUndefined();
    expect(identity.body.toString("utf8")).toBe(htmlShell);

    const small = await requestRaw(app, "/small", { "Accept-Encoding": "br, gzip" });
    expect(small.headers["content-encoding"]).toBeUndefined();
    expect(small.body.toString("utf8")).toBe("<html><body>ok</body></html>");

    const asset = await requestRaw(app, "/asset.js", { "Accept-Encoding": "br, gzip" });
    expect(asset.headers["content-encoding"]).toBeUndefined();
    expect(asset.body.toString("utf8")).toContain("export const data");

    const head = await requestRaw(app, "/root", { "Accept-Encoding": "br, gzip" }, "HEAD");
    expect(head.statusCode).toBe(200);
    expect(head.body.length).toBe(0);
  });
});
