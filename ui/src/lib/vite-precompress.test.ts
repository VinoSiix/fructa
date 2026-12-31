import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { Plugin } from "vite";
import { precompressUiAssets } from "./vite-precompress";

function hookFn(hook: Plugin["configResolved"] | Plugin["closeBundle"]): (...args: never[]) => void {
  const handler = typeof hook === "function" ? hook : hook?.handler;
  if (typeof handler !== "function") throw new Error("plugin hook missing");
  return handler as (...args: never[]) => void;
}

function runPlugin(outDir: string) {
  const plugin = precompressUiAssets();
  hookFn(plugin.configResolved!)({ root: path.dirname(outDir), build: { outDir: path.basename(outDir) } } as never);
  hookFn(plugin.closeBundle!)();
}

describe("precompressUiAssets", () => {
  it("writes valid .br/.gz siblings for compressible assets and skips tiny or non-text files", () => {
    const root = mkdtempSync(path.join(tmpdir(), "fructa-precompress-"));
    try {
      const outDir = path.join(root, "dist");
      mkdirSync(outDir);
      const big = "x".repeat(4096);
      writeFileSync(path.join(outDir, "app.js"), big);
      writeFileSync(path.join(outDir, "styles.css"), big);
      writeFileSync(path.join(outDir, "tiny.js"), "x".repeat(64));
      writeFileSync(path.join(outDir, "image.png"), Buffer.alloc(4096));

      runPlugin(outDir);

      for (const name of ["app.js", "styles.css"]) {
        const source = readFileSync(path.join(outDir, name));
        const br = readFileSync(path.join(outDir, `${name}.br`));
        const gz = readFileSync(path.join(outDir, `${name}.gz`));
        expect(brotliDecompressSync(br).equals(source)).toBe(true);
        expect(gunzipSync(gz).equals(source)).toBe(true);
      }
      // Below the 256 B floor and non-compressible extensions get no siblings.
      const siblings = readdirSync(outDir).filter(name => /\.(?:br|gz)$/.test(name)).sort();
      expect(siblings).toEqual(["app.js.br", "app.js.gz", "styles.css.br", "styles.css.gz"]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("removes stale .partial siblings left by an interrupted build", () => {
    const root = mkdtempSync(path.join(tmpdir(), "fructa-precompress-"));
    try {
      const outDir = path.join(root, "dist");
      mkdirSync(outDir);
      writeFileSync(path.join(outDir, "app.js"), "y".repeat(4096));
      // Simulate a kill mid-write from a previous run.
      writeFileSync(path.join(outDir, "app.js.br.partial"), "truncated");

      runPlugin(outDir);

      expect(brotliDecompressSync(readFileSync(path.join(outDir, "app.js.br"))).toString()).toBe("y".repeat(4096));
      expect(() => readFileSync(path.join(outDir, "app.js.br.partial"))).toThrow();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});