/**
 * Identity of the loaded UI bundle.
 *
 * Production builds serve every module from a content-hashed asset URL
 * (`/assets/<name>-<hash>.js`), and the entry chunk's name is the deploy
 * identity the service worker stamps into `sw.js` (see vite-sw-build-id).
 * Reading that identity from `import.meta.url` at runtime keeps the bundle's
 * bytes independent of the repository commit: the previous compile-time git
 * SHA `define` changed the entry chunk's content — and therefore its hash —
 * on every commit, and because chunk content embeds sibling chunks' hashed
 * filenames as import specifiers, one commit renamed 72% of all chunks
 * (measured 640/886 on a SHA-only change), invalidating every user's
 * `immutable` asset cache on the next rebuild even when the UI did not
 * change.
 *
 * In development and tests modules are served from source paths (no
 * `/assets/…-<hash>.js` shape), so no stamp exists and callers keep their
 * unstamped behavior: Sentry omits `release`, the tracing resource omits
 * `service.version`, and the persisted query cache stays unstamped.
 */
const ASSET_CHUNK_URL = /\/assets\/([A-Za-z0-9_-]+-[A-Za-z0-9_-]{8,})\.js(?:[?#].*)?$/;

/** The `<name>-<hash>` identity of the chunk `moduleUrl` was served from, or null. */
export function resolveLoadedBundleBuildId(moduleUrl: string): string | null {
  const match = ASSET_CHUNK_URL.exec(moduleUrl);
  return match?.[1] ?? null;
}