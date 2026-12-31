import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Persist transforms across runs (measured pattern: ui/vitest.config.ts).
    fsModuleCache: true,
    environment: "node",
    hookTimeout: 30_000,
    teardownTimeout: 30_000,
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
  },
});
