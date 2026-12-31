import type { RequestHandler } from "express";
import { promisify } from "node:util";
import { brotliCompress, constants, deflate, gzip, zstdCompress } from "node:zlib";

export const API_COMPRESSION_THRESHOLD_BYTES = 1024;

const gzipAsync = promisify(gzip);
const deflateAsync = promisify(deflate);
const brotliAsync = promisify(brotliCompress);
// Quality 5 measured on real API payloads (~11% smaller than gzip at both
// 45.8 KB and 52.9 KB, at gzip-like CPU cost); quality 9 costs ~20x the time
// for ~1% extra ratio, so it is not worth it on a request path.
const BROTLI_QUALITY = 5;
const zstdAsync = promisify(zstdCompress);
// Level 9 measured on real API payloads (45.8 KB / 52.9 KB JSON): within ~5%
// of the brotli-L5 ratio (3,628 B vs 3,447; 5,080 vs 4,822) without ultra
// levels' cost - levels 12+ narrow the gap to ~3-4% but run 5-20x slower
// and still lose to brotli.
const ZSTD_COMPRESSION_LEVEL = 9;

type SupportedEncoding = "gzip" | "deflate" | "br" | "zstd";

// Highest-quality wins on equal q; ties break brotli-first, mirroring the
// static-asset encoding policy (precompressed .br siblings are preferred too).
// zstd ranks last: its measured ratio loses to br/gzip/deflate at every
// affordable level, so it serves only clients that offer none of the other
// three - previously those clients received the full uncompressed body.
const ENCODING_PREFERENCE: SupportedEncoding[] = ["br", "gzip", "deflate", "zstd"];

type CompressionOptions = {
  thresholdBytes?: number;
  isCompressibleContentType: (contentType: unknown) => boolean;
};

type EncodingPreference = {
  encoding: string;
  q: number;
};

function parseAcceptEncoding(value: string | string[] | undefined): EncodingPreference[] {
  const raw = Array.isArray(value) ? value.join(",") : value;
  if (!raw) return [];

  return raw
    .split(",")
    .map((part) => {
      const [encodingPart, ...paramParts] = part.trim().split(";");
      const encoding = encodingPart?.trim().toLowerCase() ?? "";
      const qParam = paramParts
        .map((param) => param.trim())
        .find((param) => param.toLowerCase().startsWith("q="));
      const parsedQ = qParam ? Number(qParam.slice(2)) : 1;
      const q = Number.isFinite(parsedQ) ? parsedQ : 0;
      return { encoding, q };
    })
    .filter((entry) => entry.encoding.length > 0);
}

function selectEncoding(value: string | string[] | undefined): SupportedEncoding | null {
  const preferences = parseAcceptEncoding(value).filter((entry) => entry.q > 0);
  const findQ = (encoding: SupportedEncoding) =>
    preferences.find((entry) => entry.encoding === encoding)?.q ??
    preferences.find((entry) => entry.encoding === "*")?.q ??
    0;

  let selected: SupportedEncoding | null = null;
  let selectedQ = 0;
  for (const encoding of ENCODING_PREFERENCE) {
    const q = findQ(encoding);
    if (q > selectedQ) {
      selected = encoding;
      selectedQ = q;
    }
  }
  return selected;
}

function isJsonContentType(value: unknown): boolean {
  const contentType = String(value ?? "").toLowerCase();
  return contentType.includes("application/json") || contentType.includes("+json");
}

function isHtmlContentType(value: unknown): boolean {
  const contentType = String(value ?? "").toLowerCase();
  return contentType.includes("text/html");
}

function shouldSkipForCacheControl(value: unknown): boolean {
  return /\bno-transform\b/i.test(String(value ?? ""));
}

function shouldSkipForStreamedResponse(res: Parameters<RequestHandler>[1]): boolean {
  return (
    res.hasHeader("Content-Disposition") ||
    res.hasHeader("Accept-Ranges") ||
    res.hasHeader("Content-Range")
  );
}

function statusAllowsBody(statusCode: number): boolean {
  return statusCode !== 204 && statusCode !== 304 && statusCode >= 200;
}

function shouldPassthroughWrite(
  res: Parameters<RequestHandler>[1],
  isCompressibleContentType: (contentType: unknown) => boolean,
): boolean {
  const contentType = res.getHeader("Content-Type");
  const alreadyEncoded = res.hasHeader("Content-Encoding") && String(res.getHeader("Content-Encoding")).toLowerCase() !== "identity";
  return (
    // writeHead() may already have committed the response head (better-call
    // does this before streaming the body); headers can no longer change, so
    // buffering for compression would only risk corrupting the stream.
    res.headersSent ||
    alreadyEncoded ||
    !statusAllowsBody(res.statusCode) ||
    shouldSkipForCacheControl(res.getHeader("Cache-Control")) ||
    shouldSkipForStreamedResponse(res) ||
    contentType === undefined ||
    !isCompressibleContentType(contentType)
  );
}

function weakenStrongEtag(res: Parameters<RequestHandler>[1]): void {
  const etag = res.getHeader("ETag");
  if (etag === undefined) return;

  const weaken = (value: string) => /^W\//i.test(value) ? value : `W/${value}`;
  if (Array.isArray(etag)) {
    res.setHeader("ETag", etag.map((value) => weaken(String(value))));
    return;
  }

  res.setHeader("ETag", weaken(String(etag)));
}

function toBodyBuffer(chunk: unknown, encoding: BufferEncoding | undefined): Buffer {
  if (Buffer.isBuffer(chunk)) return chunk;
  // Handlers bridged from web Response streams (e.g. Better Auth via
  // better-call) write Uint8Array chunks; String(chunk) would serialize them
  // as comma-separated byte values and corrupt the body.
  if (chunk instanceof Uint8Array) return Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  return Buffer.from(String(chunk), encoding);
}

function normalizeEndArgs(args: unknown[]): {
  chunk: unknown;
  encoding: BufferEncoding | undefined;
  callback: (() => void) | undefined;
} {
  const [chunk, encodingOrCallback, callback] = args;
  return {
    chunk,
    encoding: typeof encodingOrCallback === "string" ? encodingOrCallback as BufferEncoding : undefined,
    callback:
      typeof encodingOrCallback === "function"
        ? encodingOrCallback as () => void
        : typeof callback === "function"
          ? callback as () => void
          : undefined,
  };
}

function contentCompression(options: CompressionOptions): RequestHandler {
  const { thresholdBytes = API_COMPRESSION_THRESHOLD_BYTES, isCompressibleContentType } = options;

  return (req, res, next) => {
    const selectedEncoding = selectEncoding(req.headers["accept-encoding"]);
    if (!selectedEncoding || req.method === "HEAD") {
      next();
      return;
    }

    const chunks: Buffer[] = [];
    const writeCallbacks: Array<() => void> = [];
    let passthrough = false;

    const originalWrite = res.write.bind(res);
    const originalEnd = res.end.bind(res);
    const originalFlushHeaders = res.flushHeaders?.bind(res);

    const restore = () => {
      res.write = originalWrite as typeof res.write;
      res.end = originalEnd as typeof res.end;
      if (originalFlushHeaders) {
        res.flushHeaders = originalFlushHeaders as typeof res.flushHeaders;
      }
    };

    const beginPassthrough = () => {
      if (passthrough) return;
      passthrough = true;
      restore();
      for (const buffered of chunks.splice(0)) {
        originalWrite(buffered);
      }
      for (const writeCallback of writeCallbacks.splice(0)) writeCallback();
    };

    res.write = ((chunk: unknown, encodingOrCallback?: BufferEncoding | ((error?: Error | null) => void), callback?: (error?: Error | null) => void) => {
      if (passthrough) {
        return originalWrite(chunk as never, encodingOrCallback as never, callback as never);
      }
      if (shouldPassthroughWrite(res, isCompressibleContentType)) {
        beginPassthrough();
        return originalWrite(chunk as never, encodingOrCallback as never, callback as never);
      }
      if (chunk !== undefined) {
        chunks.push(toBodyBuffer(chunk, typeof encodingOrCallback === "string" ? encodingOrCallback : undefined));
      }
      const writeCallback = typeof encodingOrCallback === "function" ? encodingOrCallback : callback;
      if (writeCallback) writeCallbacks.push(() => writeCallback(null));
      return true;
    }) as typeof res.write;

    res.end = ((...args: unknown[]) => {
      restore();
      const { chunk, encoding, callback } = normalizeEndArgs(args);
      if (chunk !== undefined) {
        chunks.push(toBodyBuffer(chunk, encoding));
      }

      const body = Buffer.concat(chunks);
      const alreadyEncoded = res.hasHeader("Content-Encoding") && String(res.getHeader("Content-Encoding")).toLowerCase() !== "identity";
      const shouldCompress =
        !passthrough &&
        !res.headersSent &&
        !alreadyEncoded &&
        statusAllowsBody(res.statusCode) &&
        body.length >= thresholdBytes &&
        isCompressibleContentType(res.getHeader("Content-Type")) &&
        !shouldSkipForCacheControl(res.getHeader("Cache-Control")) &&
        !shouldSkipForStreamedResponse(res);

      if (!shouldCompress) {
        const result = originalEnd(body, callback);
        for (const writeCallback of writeCallbacks) writeCallback();
        return result;
      }

      void (async () => {
        try {
          const compressed = selectedEncoding === "gzip"
            ? await gzipAsync(body)
            : selectedEncoding === "deflate"
              ? await deflateAsync(body)
              : selectedEncoding === "br"
                ? await brotliAsync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: BROTLI_QUALITY } })
                : await zstdAsync(body, { params: { [constants.ZSTD_c_compressionLevel]: ZSTD_COMPRESSION_LEVEL } });
          res.vary("Accept-Encoding");
          res.setHeader("Content-Encoding", selectedEncoding);
          res.setHeader("Content-Length", String(compressed.length));
          weakenStrongEtag(res);
          res.removeHeader("Content-MD5");
          originalEnd(compressed, callback);
          for (const writeCallback of writeCallbacks) writeCallback();
        } catch (error) {
          // Compression is best-effort: never turn a healthy response into a
          // dropped connection. Send the original body if the head allows it.
          try {
            originalEnd(body, callback);
            for (const writeCallback of writeCallbacks) writeCallback();
          } catch {
            res.destroy(error instanceof Error ? error : new Error(String(error)));
          }
        }
      })();
      return res;
    }) as typeof res.end;

    if (originalFlushHeaders) {
      res.flushHeaders = (() => {
        passthrough = true;
        restore();
        return originalFlushHeaders();
      }) as typeof res.flushHeaders;
    }

    next();
  };
}

export function apiCompression(options: { thresholdBytes?: number } = {}): RequestHandler {
  return contentCompression({
    thresholdBytes: options.thresholdBytes,
    isCompressibleContentType: isJsonContentType,
  });
}

/**
 * Compress dynamically rendered HTML shells (SPA index/fallback and the Vite
 * dev HTML handler) with the same encoding negotiation, threshold, and header
 * handling as API JSON. Static-file handlers that already serve precompressed
 * siblings bypass this via the existing Content-Encoding passthrough.
 */
export function uiHtmlCompression(options: { thresholdBytes?: number } = {}): RequestHandler {
  return contentCompression({
    thresholdBytes: options.thresholdBytes,
    isCompressibleContentType: isHtmlContentType,
  });
}
