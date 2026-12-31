/**
 * Catalog-free URL builders for the Apps Connect wizard. Kept separate from
 * `app-connect-policy.ts` (which derives OAuth entry points from the full app
 * catalog) so links-only consumers such as skill sources do not pull the
 * ~1 MB app-definitions chunk into their route closure.
 */

export function appSourceConnectHref(slug: string, interactionId?: string | null): string {
  const params = new URLSearchParams({ source: slug });
  if (interactionId) params.set("intent", interactionId);
  return `/apps/connect?${params.toString()}`;
}

/** Resume one exact draft through the same setup wizard used for a new app. */
export function appSourceResumeHref(slug: string, connectionId: string): string {
  return `/apps/connect?${new URLSearchParams({ source: slug, resume: connectionId }).toString()}`;
}

export function vercelConnectSourceHref(slug?: string): string {
  if (!slug) return "/apps/vercel-connect";
  return `/apps/vercel-connect?${new URLSearchParams({ source: slug }).toString()}`;
}

export function resolveAppsConnectRouteKey(input: {
  serviceSlug?: string | null;
  appKey?: string | null;
  sourceSlug?: string | null;
}): string | undefined {
  return input.serviceSlug ?? input.appKey ?? input.sourceSlug ?? undefined;
}
