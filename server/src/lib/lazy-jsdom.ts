import { createRequire } from "node:module";
import type * as Jsdom from "jsdom";

type JsdomRuntime = typeof Jsdom;

const require = createRequire(import.meta.url);
let cached: JsdomRuntime | undefined;

/**
 * jsdom is CJS and expensive to initialize (~250-300 ms), but only routes that
 * sanitize SVG/HTML need it. Load it on first use so server startup does not
 * pay for it. `require` is synchronous so existing sync sanitizers keep their
 * signatures.
 */
export function loadJsdom(): JsdomRuntime {
  return (cached ??= require("jsdom") as JsdomRuntime);
}
