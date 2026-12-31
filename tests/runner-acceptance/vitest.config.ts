import { defineConfig } from "vitest/config";

export default defineConfig({
  root: import.meta.dirname,
  test: {
    // Persist transforms across runs (measured pattern: ui/vitest.config.ts).
    fsModuleCache: true,
    name: "runner-acceptance",
    include: ["**/*.test.ts"],
    environment: "node",
  },
});
