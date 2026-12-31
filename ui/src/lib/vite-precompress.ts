import { existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { brotliCompressSync, constants as zlibConstants, gzipSync } from "node:zlib";
import type { Plugin } from "vite";

export const COMPRESSIBLE_EXTENSIONS = /\.(?:js|css|html|svg|json|txt|xml)$/i;
// Compression overhead only pays off above a small floor. Measured on the
// current dist: gzip grows files below ~160 B and brotli below 256 B, while
// every file >=256 B shrinks under both encodings. The old 1024 floor left
// ~330 sub-1 KB assets (~83 KB dist-wide, ~8 KB per dashboard load) served
// raw, because staticUiPrecompressed has no per-request compression fallback.
export const MIN_BYTES = 256;
// Sibling writes go through a temp file + rename so an interrupted build (the
// dev-runner or a CI worker killed mid-`closeBundle`) can never leave a
// truncated `.br`/`.gz` behind: `staticUiPrecompressed` serves whatever
// sibling exists with `Content-Encoding: br`, and a half-written file would
// ship broken bytes to every browser. Stale temps from a killed run are
// removed on the next pass.
export const PARTIAL_SUFFIX = ".partial";

function writeSiblingAtomic(targetPath: string, data: Buffer): void {
  const tempPath = `${targetPath}${PARTIAL_SUFFIX}`;
  writeFileSync(tempPath, data);
  renameSync(tempPath, targetPath);
}

function listFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(fullPath));
    else if (entry.isFile()) files.push(fullPath);
  }
  return files;
}

/**
 * Emit sibling `.br` and `.gz` files for compressible static UI assets.
 *
 * The server serves these precompressed files without running a per-request
 * compressor (see `staticUiPrecompressed`), so browsers get Brotli q11 or
 * gzip -9 bytes for hashed assets and copied public files alike.
 */
export function precompressUiAssets(): Plugin {
  let outDir = "";
  return {
    name: "fructa-precompress-ui-assets",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      if (!outDir || !existsSync(outDir)) return;
      let compressed = 0;
      for (const filePath of listFiles(outDir)) {
        if (filePath.endsWith(PARTIAL_SUFFIX)) {
          rmSync(filePath, { force: true });
          continue;
        }
        if (!COMPRESSIBLE_EXTENSIONS.test(filePath) || /\.(?:br|gz)$/i.test(filePath)) continue;
        const source = readFileSync(filePath);
        if (source.length < MIN_BYTES) continue;
        if (statSync(filePath).size === 0) continue;
        const brotli = brotliCompressSync(source, {
          params: {
            [zlibConstants.BROTLI_PARAM_QUALITY]: 11,
            [zlibConstants.BROTLI_PARAM_SIZE_HINT]: source.length,
          },
        });
        const gzip = gzipSync(source, { level: 9 });
        writeSiblingAtomic(`${filePath}.br`, brotli);
        writeSiblingAtomic(`${filePath}.gz`, gzip);
        compressed += 1;
      }
      if (compressed > 0) {
        console.log(`[fructa-precompress] wrote .br/.gz siblings for ${compressed} files`);
      }
    },
  };
}
