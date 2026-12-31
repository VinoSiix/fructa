import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Persist transforms across runs (measured pattern: ui/vitest.config.ts).
    fsModuleCache: true,
    include: [
      "test/unit/**/*.test.ts",
      ...(process.env.RUN_K8S_INTEGRATION_TESTS === "1" ? ["test/integration/**/*.test.ts"] : []),
    ],
    testTimeout: process.env.RUN_K8S_INTEGRATION_TESTS === "1" ? 120_000 : 5_000,
    environment: "node",
  },
});
