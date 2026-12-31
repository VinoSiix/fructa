import assert from "node:assert/strict";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { scanDistPrecompressed } from "./check-dist-precompressed.mjs";
import { COMPRESSIBLE_EXTENSIONS, MIN_BYTES, PARTIAL_SUFFIX } from "../ui/src/lib/vite-precompress.ts";

function withTempDist(run) {
  const distDir = mkdtempSync(path.join(os.tmpdir(), "fructa-dist-check-"));
  try {
    return run(distDir);
  } finally {
    rmSync(distDir, { recursive: true, force: true });
  }
}

function writeAsset(distDir, relative, content) {
  const target = path.join(distDir, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
  return target;
}

function writeSiblings(target) {
  const source = readSource(target);
  writeFileSync(`${target}.br`, brotliCompressSync(source));
  writeFileSync(`${target}.gz`, gzipSync(source));
}

function readSource(target) {
  return readFileSync(target);
}

const payload = "x".repeat(MIN_BYTES + 64);

test("gate constants come from the build plugin", () => {
  assert.ok(COMPRESSIBLE_EXTENSIONS.test("app.js"));
  assert.ok(COMPRESSIBLE_EXTENSIONS.test("style.CSS"));
  assert.ok(!COMPRESSIBLE_EXTENSIONS.test("logo.png"));
  assert.equal(typeof MIN_BYTES, "number");
  assert.equal(PARTIAL_SUFFIX, ".partial");
});

test("a complete dist passes with no offenses", () => {
  withTempDist((distDir) => {
    const asset = writeAsset(distDir, "assets/index-abc123.js", payload);
    writeSiblings(asset);
    const other = writeAsset(distDir, "assets/lazy-def456.css", payload);
    writeSiblings(other);

    const { checked, offenses } = scanDistPrecompressed(distDir);
    assert.equal(checked, 2);
    assert.deepEqual(offenses, []);
  });
});

test("missing siblings are flagged as served-uncompressed defects", () => {
  withTempDist((distDir) => {
    const asset = writeAsset(distDir, "assets/index-abc123.js", payload);
    writeFileSync(`${asset}.br`, brotliCompressSync(Buffer.from(payload)));
    // .gz sibling deliberately missing (the pass-50 killed-build shape)

    const { checked, offenses } = scanDistPrecompressed(distDir);
    assert.equal(checked, 1);
    assert.equal(offenses.length, 1);
    assert.equal(offenses[0].kind, "missing");
    assert.equal(offenses[0].relative, "assets/index-abc123.js");
    assert.match(offenses[0].detail, /\.gz/);
  });
});

test("truncated siblings are flagged as corrupt, not silently passed", () => {
  withTempDist((distDir) => {
    const asset = writeAsset(distDir, "assets/app.js", payload);
    writeSiblings(asset);
    // Simulate a truncated sibling write: cut the .br in half.
    const br = readFileSync(`${asset}.br`);
    writeFileSync(`${asset}.br`, br.subarray(0, Math.floor(br.length / 2)));

    const { offenses } = scanDistPrecompressed(distDir);
    assert.equal(offenses.length, 1);
    assert.equal(offenses[0].kind, "corrupt");
    assert.match(offenses[0].detail, /\.br/);
  });
});

test("stale .partial temps from a killed run are flagged", () => {
  withTempDist((distDir) => {
    const asset = writeAsset(distDir, "assets/app.js", payload);
    writeSiblings(asset);
    writeAsset(distDir, `assets/app.js${PARTIAL_SUFFIX}`, "half-written temp");

    const { offenses } = scanDistPrecompressed(distDir);
    assert.equal(offenses.length, 1);
    assert.equal(offenses[0].kind, "stale-partial");
    assert.equal(offenses[0].relative, `assets/app.js${PARTIAL_SUFFIX}`);
  });
});

test("sub-floor and non-compressible assets are ignored", () => {
  withTempDist((distDir) => {
    writeAsset(distDir, "assets/tiny.js", "x".repeat(MIN_BYTES - 1));
    writeAsset(distDir, "assets/logo.png", payload);
    writeAsset(distDir, "assets/empty.js", "");

    const { checked, offenses } = scanDistPrecompressed(distDir);
    assert.equal(checked, 0);
    assert.deepEqual(offenses, []);
  });
});