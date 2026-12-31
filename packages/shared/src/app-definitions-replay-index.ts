import { APP_CATALOG_URL_PATTERNS } from "./app-catalog-url-patterns.generated.js";
import { APP_STORE_HIDDEN_SLUGS, CONNECTABLE_APP_SLUGS } from "./app-catalog-slugs.js";

/**
 * Compact app-catalog index for the session replay work-content privacy
 * check: the union of connectable and store-hidden slugs plus the URL
 * patterns of each member. Derived from the same catalog data as
 * `APP_DEFINITIONS` (pinned by `app-definitions-replay-index.test.ts`) but
 * carries none of the full definition payload, so routes that mount the
 * replay visibility check never download the ~1 MB catalog chunk.
 */
export const REPLAY_CATALOG_SLUGS: ReadonlySet<string> = new Set([
  ...CONNECTABLE_APP_SLUGS,
  ...APP_STORE_HIDDEN_SLUGS,
]);

export const REPLAY_CATALOG_URL_PATTERNS: ReadonlyMap<string, readonly string[]> = new Map(
  APP_CATALOG_URL_PATTERNS.filter(([slug]) => REPLAY_CATALOG_SLUGS.has(slug)),
);