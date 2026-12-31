import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Persist transforms across runs (measured pattern: ui/vitest.config.ts).
    fsModuleCache: true,
    environment: "node",
    // Scope tests to src: vitest 5 does not exclude dist by default, and the
    // default include also matched stale compiled dist/*.test.js copies.
    include: ["src/**/*.test.ts"],
  },
});
