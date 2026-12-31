import path from "path";
import { createRequire } from "node:module";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { createUiDevWatchOptions } from "./src/lib/vite-watch";
import { createApiProxy } from "./src/lib/vite-api-proxy";
import { serviceWorkerBuildIdPlugin } from "./src/lib/vite-sw-build-id";
import { preloadIssueDetail } from "./src/lib/vite-issue-detail-preload";
import { precompressUiAssets } from "./src/lib/vite-precompress";

const apiProxy = createApiProxy();
const require = createRequire(__dirname);

/**
 * react-router 7.x exports "." and "./dom" only through dist/development
 * (remix-run/react-router#14102, #14753), so a production build bundles the
 * development chunk with `ENABLE_DEV_WARNINGS = true` and ships every
 * development-warning string and check inside the entry bundle. Pin both
 * subpaths to the mirrored dist/production build (byte-identical apart from
 * that flag) for production builds; dev and tests keep the development build
 * and its warnings.
 */
function reactRouterProductionAliases(): Array<{ find: RegExp; replacement: string }> {
  const routerDomDir = path.dirname(require.resolve("react-router-dom"));
  const routerPkg = require.resolve("react-router/package.json", { paths: [routerDomDir] });
  const production = path.join(path.dirname(routerPkg), "dist", "production");
  // Anchored regexes: a bare string key would prefix-match "react-router/dom"
  // through the "react-router" entry first.
  return [
    { find: /^react-router$/, replacement: path.join(production, "index.mjs") },
    { find: /^react-router\/dom$/, replacement: path.join(production, "dom-export.mjs") },
  ];
}

// Reshaped ships its stylesheet with @custom-media tokens. Resolve the four
// viewport breakpoints so Vite's CSS pipeline emits valid media queries.
function reshapedCssCompatPlugin() {
  const breakpoints: Record<string, string> = {
    "--rs-viewport-s": "(max-width: 659px)",
    "--rs-viewport-m": "(min-width: 660px)",
    "--rs-viewport-l": "(min-width: 900px)",
    "--rs-viewport-xl": "(min-width: 1280px)",
  };
  return {
    name: "fructa:reshaped-css-compat",
    enforce: "pre" as const,
    transform(code: string, id: string) {
      if (!/\/reshaped\/.*\.css(\?|$)/.test(id)) return null;
      let next = code;
      for (const [token, query] of Object.entries(breakpoints)) {
        next = next.replaceAll(`(${token})`, query);
      }
      return next === code ? null : { code: next, map: null };
    },
  };
}

/**
 * `codeSplitting.inlineChunks` with `maxSize > 0` is es-format-only: rolldown
 * rejects the option combination with any other `output.format`. The app
 * builds es; keep the option out of non-es builds (the iife component-names
 * probe) so they do not inherit an option they cannot use.
 */
const inlineChunksEsOnlyPlugin: Plugin = {
  name: "fructa:inline-chunks-es-only",
  config(config) {
    const output = config.build?.rolldownOptions?.output;
    if (!output || output.format === undefined || output.format === "es") return;
    const codeSplitting = output.codeSplitting;
    if (codeSplitting && typeof codeSplitting === "object") {
      delete codeSplitting.inlineChunks;
    }
  },
};

export default defineConfig(({ mode, command }) => ({
  plugins: [inlineChunksEsOnlyPlugin, reshapedCssCompatPlugin(), react(), tailwindcss(), serviceWorkerBuildIdPlugin(), preloadIssueDetail(), precompressUiAssets()],
  build: {
    minify: "esbuild",
    rolldownOptions: {
      // Required explicitly by `codeSplitting.inlineChunks`; "exports-only"
      // keeps entry-exported bindings as files while allowing the inlining.
      preserveEntrySignatures: "exports-only",
      output: {
        codeSplitting: {
          groups: [
            { name: "board-startup", tags: ["$initial"], priority: 10 },
            // No named groups for the big page modules: rolldown's default
            // includeDependenciesRecursively would drag each captured page's
            // whole dependency graph — shared components and @fructa/shared
            // helpers included — into the page chunk, so 170+ other lazy
            // chunks statically imported the multi-megabyte page chunk and
            // unrelated routes preloaded it on startup. Automatic chunking
            // gives each dynamic page its own chunk and puts shared code in
            // small common chunks without circular group↔chunk imports.
          ],
          // Automatic chunking emits one tiny shared chunk per widely
          // imported module — in this app mostly lucide icons plus small
          // hook/helper modules (~364 chunks under 2 KB in dist). A single
          // dashboard visit fetched 116 JS chunks; on HTTP/1.1's ~6-connection
          // limit the queue, not the bytes, delayed module-graph evaluation.
          // Inlining common chunks under 8 KB into their consumers collapses
          // the request count. Measured trade: a dashboard visit drops from
          // ~150 resources / 116 JS chunks to ~83 / 41 and paints faster, at
          // the cost of ~+5% JS body per visit (inlined copies land where two
          // visit-path consumers overlap; dist-wide duplication ~+1.7 MB).
          // Tighter maxDuplicatedSize (4,096) or a 2 KB maxSize measured worse
          // on every axis: file overhead plus fewer requests eliminated.
          inlineChunks: { maxSize: 8192 },
        },
      },
    },
  },
  esbuild:
    mode === "production"
      ? {
          // React's component trace uses function names. Keep those useful in
          // error reports without publishing source maps or page context.
          keepNames: true,
          drop: ["console", "debugger"],
          legalComments: "none",
        }
      : undefined,
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(__dirname, "./src") },
      { find: "lexical", replacement: path.resolve(__dirname, "./node_modules/lexical/dist/Lexical.mjs") },
      ...(command === "build" && mode === "production" ? reactRouterProductionAliases() : []),
    ],
    // assistant-ui splits its runtime across peer packages; without dedupe the
    // dev optimizer can bundle two copies and context lookups fail.
    dedupe: [
      "@assistant-ui/react",
      "@assistant-ui/react-markdown",
      "@assistant-ui/core",
      "@assistant-ui/store",
      "@assistant-ui/tap",
    ],
  },
  server: {
    port: 5173,
    watch: createUiDevWatchOptions(process.cwd()),
    proxy: apiProxy,
  },
  preview: {
    port: 3101,
    host: "0.0.0.0",
    allowedHosts: true,
    proxy: apiProxy,
  },
}));
