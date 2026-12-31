import fs from "node:fs";
import { createIsolatedTestHome } from "./helpers/isolated-test-home.js";
import { beforeEach } from "vitest";
import { markServerEnvironment } from "@fructa/adapter-utils/remote-command-environment";
import os from "node:os";
import path from "node:path";

// Keep the original home available only for read-only host port-lease checks.
process.env.FRUCTA_TEST_HOST_HOME ??= process.env.FRUCTA_HOME?.trim() || path.join(os.homedir(), ".fructa");

// Receipt-spool recovery must never scan a developer's instance during tests.
const { home: fructaTestHome, cleanup: cleanupFructaTestHome } = createIsolatedTestHome();
process.env.FRUCTA_HOME = fructaTestHome;
process.env.FRUCTA_CONFIG = path.join(fructaTestHome, "config.json");
process.env.FRUCTA_INSTANCE_ID = `vt-${process.pid}`;
// Setup-file afterAll hooks run before suites drain asynchronous heartbeats.
// Cleanup at worker exit, after all suite teardown, avoids deleting live state.
process.once("exit", cleanupFructaTestHome);
markServerEnvironment();

if (!process.env.CODEX_HOME) {
  const codexHome = fs.mkdtempSync(path.join(os.tmpdir(), "fructa-vitest-codex-home-"));
  fs.writeFileSync(path.join(codexHome, "auth.json"), '{"OPENAI_API_KEY":"sk-vitest"}\n', { mode: 0o600 });
  process.env.CODEX_HOME = codexHome;
}

// The automatic Tailscale HTTPS default (PAP-17158) probes for a real host
// broker socket, so leaving it enabled would make every test that starts a
// service named `fructa-dev` behave differently on a broker-capable host
// than on CI. Tests that exercise the default opt in explicitly.
if (!process.env.FRUCTA_MANAGED_RUNTIME_HTTPS) {
  process.env.FRUCTA_MANAGED_RUNTIME_HTTPS = "off";
}

beforeEach(async () => {
  const { invalidateInstanceSettingsCache } = await import("../services/instance-settings-cache.js");
  invalidateInstanceSettingsCache();
});
