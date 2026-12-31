#!/usr/bin/env node
/**
 * check-dist-precompressed.mjs
 *
 * Gate that every compressible asset in the built UI dist has a valid
 * precompressed sibling pair (`.br` + `.gz`), and that no stale `.partial`
 * temp files from an interrupted build are left behind.
 *
 * Why: `staticUiPrecompressed` serves whatever sibling exists and falls back
 * to the raw file otherwise, with no per-request compression. A build killed
 * mid-`closeBundle` (the pass-50 incident: 717 of 895 assets left without
 * siblings) therefore serves the FULL uncompressed payload — measured 4x the
 * dashboard transfer size — and nothing in the repo noticed for ~7 minutes.
 * The vite plugin now writes siblings atomically, so a killed build can only
 * leave siblings MISSING; this check turns that silent regression into a
 * failing gate.
 *
 * The compressible-extension list, size floor, and temp suffix are imported
 * from the build plugin itself (ui/src/lib/vite-precompress.ts) so the gate
 * can never drift from what the build actually produces.
 *
 * Usage: node scripts/check-dist-precompressed.mjs [distDir]
 * (defaults to <repoRoot>/ui/dist)
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

import {
  COMPRESSIBLE_EXTENSIONS,
  MIN_BYTES,
  PARTIAL_SUFFIX,
} from "../ui/src/lib/vite-precompress.ts";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_DIST_DIR = path.join(repoRoot, "ui", "dist");

const SIBLINGS = [
  { suffix: ".br", decompress: (buffer) => brotliDecompressSync(buffer) },
  { suffix: ".gz", decompress: (buffer) => gunzipSync(buffer) },
];

function listFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(fullPath));
    else if (entry.isFile()) files.push(fullPath);
  }
  return files;
}

/**
 * Scan a dist directory for precompression defects.
 *
 * Returns { checked, offenses } where offenses are
 * { relative, kind: "missing" | "corrupt" | "stale-partial", detail }.
 * `corrupt` means a sibling exists but does not decompress to the exact
 * source bytes (truncated or mismatched content).
 */
export function scanDistPrecompressed(distDir) {
  const offenses = [];
  let checked = 0;

  for (const filePath of listFiles(distDir)) {
    const relative = path.relative(distDir, filePath).split(path.sep).join("/");

    if (filePath.endsWith(PARTIAL_SUFFIX)) {
      offenses.push({
        relative,
        kind: "stale-partial",
        detail: `stale ${PARTIAL_SUFFIX} temp left by an interrupted build`,
      });
      continue;
    }
    if (!COMPRESSIBLE_EXTENSIONS.test(filePath) || /\.(?:br|gz)$/i.test(filePath)) continue;

    let source;
    try {
      source = readFileSync(filePath);
    } catch {
      continue;
    }
    if (source.length === 0 || source.length < MIN_BYTES) continue;
    checked += 1;

    for (const { suffix, decompress } of SIBLINGS) {
      const siblingPath = `${filePath}${suffix}`;
      if (!existsSync(siblingPath)) {
        offenses.push({
          relative,
          kind: "missing",
          detail: `missing ${suffix} sibling (served uncompressed)`,
        });
        continue;
      }
      try {
        const decompressed = decompress(readFileSync(siblingPath));
        if (!decompressed.equals(source)) {
          offenses.push({
            relative,
            kind: "corrupt",
            detail: `${suffix} sibling does not decompress to the source bytes`,
          });
        }
      } catch {
        offenses.push({
          relative,
          kind: "corrupt",
          detail: `${suffix} sibling fails to decompress (truncated write?)`,
        });
      }
    }
  }

  return { checked, offenses };
}

export function runCheck({
  distDir = DEFAULT_DIST_DIR,
  log = console.log,
  error = console.error,
} = {}) {
  if (!existsSync(distDir)) {
    error(`ERROR: dist directory not found: ${distDir}\nRun the UI build (pnpm --filter @fructa/ui build) first.`);
    return 1;
  }

  const { checked, offenses } = scanDistPrecompressed(distDir);

  if (offenses.length > 0) {
    const byKind = new Map();
    for (const offense of offenses) {
      byKind.set(offense.kind, (byKind.get(offense.kind) ?? 0) + 1);
    }
    const summary = [...byKind.entries()].map(([kind, count]) => `${count} ${kind}`).join(", ");
    error(
      `ERROR: ${offenses.length} precompression defect(s) in ${distDir} (${summary}) across ${checked} compressible assets.\n`,
    );
    for (const offense of offenses) {
      error(`  ${offense.relative}: ${offense.detail}`);
    }
    error(
      "\nA killed build can leave siblings missing; the server then serves the raw\n" +
        "uncompressed payload with no fallback compressor. Re-run the UI build\n" +
        "(pnpm --filter @fructa/ui build) so vite-precompress rewrites the full sibling set.",
    );
    return 1;
  }

  log(`  ✓  All ${checked} compressible dist assets have valid .br/.gz siblings; no stale ${PARTIAL_SUFFIX} temps.`);
  return 0;
}

function isMainModule() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

if (isMainModule()) {
  const distDir = process.argv[2] ? path.resolve(process.cwd(), process.argv[2]) : DEFAULT_DIST_DIR;
  process.exit(runCheck({ distDir }));
}