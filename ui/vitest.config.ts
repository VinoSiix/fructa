import path from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
      lexical: path.resolve(import.meta.dirname, "./node_modules/lexical/dist/Lexical.mjs"),
    },
  },
  test: {
    environment: "node",
    // Vitest re-does module transforms on EVERY narrow ui run (2026-12-26
    // measurement: TaskListPagination.test.tsx spent 10.88s of 25.60s (43%)
    // transforming and vitest itself printed the fsModuleCache hint; the
    // heaviest file TaskChatThread.test.tsx spent ~20s of ~80s (24-25%) on
    // transforms, re-done on every run). The fs module cache stores each
    // transformed module under a sha1 of (id + fileContent + config/environment
    // digest), so a content edit can never be served stale; the cache lives in
    // node_modules/.vitest-cache (gitignored, workspace-shared) and rebuilds
    // itself after any node_modules wipe. Same pattern as server/vitest.config.ts.
    fsModuleCache: true,
    css: { include: [/motion-tokens\.css/] },
    // Reshaped's ESM imports its CSS modules directly; let Vite inline and
    // transform the package instead of Node loading raw .css files.
    server: { deps: { inline: ["reshaped"] } },
    setupFiles: ["./vitest.setup.ts"],
  },
});
