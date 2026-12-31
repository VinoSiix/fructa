import { existsSync, statSync } from "node:fs";
import path from "node:path";
import type { RequestHandler, Response } from "express";
import { completeIdleReadOnlyResponse } from "./idle-admission.js";

/**
 * The UI build writes `.br` and `.gz` siblings next to compressible files
 * (see `ui/src/lib/vite-precompress.ts`). Serving those files avoids paying
 * for Brotli/gzip on every request; clients that do not accept either encoding
 * fall through to the uncompressed file via `staticUiFiles`.
 */
const PRECOMPRESSED_EXTENSIONS = /\.(?:js|css|html|svg|json|txt|xml)$/i;

interface PrecompressedStaticOptions {
  maxAgeSeconds?: number;
  immutable?: boolean;
  setHeaders?: (res: Response, filePath: string) => void;
}

function acceptedEncodings(header: string | undefined): Map<string, number> {
  const accepted = new Map<string, number>();
  if (!header) return accepted;
  for (const part of header.split(",")) {
    const [rawName, ...params] = part.trim().toLowerCase().split(";");
    const name = rawName.trim();
    if (!name) continue;
    let quality = 1;
    for (const param of params) {
      const [key, value] = param.trim().split("=");
      if (key === "q") {
        const parsed = Number(value);
        quality = Number.isFinite(parsed) ? parsed : 0;
      }
    }
    accepted.set(name, quality);
  }
  return accepted;
}

function preferredEncoding(header: string | undefined): "br" | "gzip" | null {
  const accepted = acceptedEncodings(header);
  const wildcard = accepted.get("*") ?? 0;
  const qualityOf = (name: string) => (accepted.has(name) ? accepted.get(name)! : wildcard);
  const br = qualityOf("br");
  const gzip = qualityOf("gzip");
  if (br <= 0 && gzip <= 0) return null;
  return br >= gzip ? "br" : "gzip";
}

function appendVary(res: Response, value: string) {
  const current = res.getHeader("Vary");
  const values = String(current ?? "")
    .split(",")
    .map(item => item.trim())
    .filter(Boolean);
  if (!values.some(item => item.toLowerCase() === value.toLowerCase())) values.push(value);
  res.setHeader("Vary", values.join(", "));
}

function sendPrecompressed(req: Parameters<RequestHandler>[0], res: Response, filePath: string, encoding: FileEncoding, options: PrecompressedStaticOptions) {
  // The file suffix is ".gz", but the HTTP content-coding token is "gzip".
  res.setHeader("Content-Encoding", encoding === "br" ? "br" : "gzip");
  appendVary(res, "Accept-Encoding");
  res.type(path.extname(filePath));
  if (options.maxAgeSeconds !== undefined) {
    const directives = [`public`, `max-age=${options.maxAgeSeconds}`];
    if (options.immutable) directives.push("immutable");
    res.setHeader("Cache-Control", directives.join(", "));
  }
  options.setHeaders?.(res, filePath);
  const complete = () => completeIdleReadOnlyResponse(req, req.app);
  res.once("finish", complete);
  res.once("close", complete);
  res.sendFile(`${filePath}.${encoding}`, { dotfiles: "allow" }, error => {
    if (error && !res.headersSent) completeIdleReadOnlyResponse(req, req.app);
  });
}

type FileEncoding = "br" | "gz";

export function staticUiPrecompressed(root: string, options: PrecompressedStaticOptions = {}): RequestHandler {
  const resolvedRoot = path.resolve(root);
  return (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    // Byte ranges address the uncompressed representation; let express.static serve those.
    if (req.headers.range) return next();
    let requestPath: string;
    try {
      requestPath = decodeURIComponent(req.path);
    } catch {
      return next();
    }
    if (!PRECOMPRESSED_EXTENSIONS.test(requestPath)) return next();
    const basename = path.basename(requestPath);
    // index.html is transformed per request (CSP/branding); root files keep their own handlers.
    if (basename === "index.html") return next();
    const filePath = path.resolve(resolvedRoot, `.${requestPath}`);
    if (!filePath.startsWith(`${resolvedRoot}${path.sep}`)) return next();
    if (!existsSync(filePath) || !statSync(filePath).isFile()) return next();
    const encoding = preferredEncoding(req.headers["accept-encoding"]);
    if (!encoding) return next();
    const compressed: FileEncoding = encoding === "br" ? "br" : "gz";
    if (!existsSync(`${filePath}.${compressed}`)) {
      const fallback: FileEncoding = compressed === "br" ? "gz" : "br";
      if (existsSync(`${filePath}.${fallback}`)) return sendPrecompressed(req, res, filePath, fallback, options);
      return next();
    }
    return sendPrecompressed(req, res, filePath, compressed, options);
  };
}
