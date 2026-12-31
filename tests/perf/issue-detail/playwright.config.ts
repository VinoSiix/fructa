import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { defineConfig } from "@playwright/test";

const PORT = Number(process.env.FRUCTA_ISSUE_PERF_PORT ?? 3201);
const EXTERNAL_URL = process.env.FRUCTA_ISSUE_PERF_BASE_URL;
if (EXTERNAL_URL) {
  const target = new URL(EXTERNAL_URL);
  if (
    !["http:", "https:"].includes(target.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) ||
    target.username || target.password || target.search || target.hash || target.pathname !== "/"
  ) {
    throw new Error("FRUCTA_ISSUE_PERF_BASE_URL must be a loopback origin for a disposable local instance; these tests create fixtures.");
  }
}
const BASE_URL = EXTERNAL_URL ?? `http://127.0.0.1:${PORT}`;
const FRUCTA_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "fructa-issue-perf-home-"));
const FRUCTA_INSTANCE_ID = "playwright-issue-perf";
const FRUCTA_CONFIG = path.join(FRUCTA_HOME, "instances", FRUCTA_INSTANCE_ID, "config.json");

process.env.FRUCTA_HOME = FRUCTA_HOME;
process.env.FRUCTA_CONFIG = FRUCTA_CONFIG;

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  timeout: 30 * 60_000,
  workers: 1,
  fullyParallel: false,
  use: {
    baseURL: BASE_URL,
    browserName: "chromium",
    headless: true,
  },
  webServer: EXTERNAL_URL ? undefined : {
    command: "pnpm fructa onboard --yes --run",
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: "pipe",
    stderr: "pipe",
    env: {
      ...process.env,
      NODE_ENV: "development",
      PORT: String(PORT),
      FRUCTA_OPEN_ON_LISTEN: "false",
      FRUCTA_HOME,
      FRUCTA_INSTANCE_ID,
      FRUCTA_CONFIG,
      FRUCTA_AGENT_JWT_SECRET: "playwright-issue-perf-agent-jwt-secret",
      FRUCTA_TOOL_ACTION_SIGNING_SECRET: "playwright-issue-perf-tool-action-signing-secret",
      FRUCTA_BIND: "loopback",
      FRUCTA_DEPLOYMENT_MODE: "local_trusted",
      FRUCTA_DEPLOYMENT_EXPOSURE: "private",
    },
  },
  outputDir: "../../../test-results/issue-detail-perf/playwright",
  reporter: [["list"]],
});
