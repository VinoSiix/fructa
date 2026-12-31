import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { resolveMigrationConnection } from "./migration-runtime.js";

describe("resolveMigrationConnection", () => {
  const previousConfig = process.env.FRUCTA_CONFIG;
  const previousDatabaseUrl = process.env.DATABASE_URL;
  const roots: string[] = [];

  afterEach(() => {
    if (previousConfig === undefined) delete process.env.FRUCTA_CONFIG;
    else process.env.FRUCTA_CONFIG = previousConfig;
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
  });

  it("rejects a live postmaster.pid owned by another data directory before connecting", async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "fructa-migration-runtime-"));
    roots.push(root);
    const dataDir = path.join(root, "pg");
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(
      path.join(dataDir, "postmaster.pid"),
      `${process.pid}\n${path.join(root, "foreign-pg")}\n123456\n55432\n`,
    );
    const configPath = path.join(root, "config.json");
    writeFileSync(
      configPath,
      JSON.stringify({
        database: {
          mode: "embedded-postgres",
          embeddedPostgresDataDir: dataDir,
          embeddedPostgresPort: 55432,
        },
      }),
    );
    process.env.FRUCTA_CONFIG = configPath;
    delete process.env.DATABASE_URL;

    await expect(resolveMigrationConnection()).rejects.toThrow("does not match this instance");
  });
});
