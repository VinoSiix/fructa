import { createRequire } from "node:module";

const requireFromPackage = createRequire(import.meta.url);

/**
 * Load a synchronous dependency on first call so its module graph stays out of
 * startup for entrypoints that re-export the using module.
 */
export function lazyRequire<T>(specifier: string): () => T {
  let loaded: T | undefined;
  return () => {
    if (loaded === undefined) loaded = requireFromPackage(specifier) as T;
    return loaded;
  };
}
