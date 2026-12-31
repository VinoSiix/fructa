import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Persist transforms across runs (measured pattern: ui/vitest.config.ts).
    fsModuleCache: true,
    include: ["tests/**/*.spec.ts"],
    environment: "node",
  },
});
