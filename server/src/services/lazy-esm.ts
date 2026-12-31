import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

/**
 * Load an ESM-only package synchronously on first call so its module graph stays
 * out of server startup. Node >= 22.12 supports require() of ES modules without
 * top-level await, and the loaded module shares the standard ESM module map.
 */
export function lazyEsmSync<T>(specifier: string): () => T {
  let loaded: T | undefined;
  return () => {
    if (loaded === undefined) {
      loaded = createRequire(import.meta.url)(
        fileURLToPath(import.meta.resolve(specifier)),
      ) as T;
    }
    return loaded;
  };
}
