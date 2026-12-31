/**
 * Pure catalog identity helpers for the built-in AI plugins: the connection
 * router pool (`ai-router-*`) and managed providers (`ai-provider-*`).
 *
 * Kept dependency-free and separate from the zod pool/provider schema modules
 * (`ai-connection-router.ts`, `ai-provider-plugin.ts`) so bundle-sensitive
 * consumers - like the session replay work-content check, which mounts on
 * every route - can derive catalog identity without downloading the schema
 * machinery on every route. The schema modules re-export these names; the
 * barrel surface is unchanged.
 */

/** Stable, collision-free catalog identity across plugin reinstallations. */
export function aiConnectionRouterSlug(pluginKey: string): string {
  return `ai-router-${Array.from(pluginKey, character => character.charCodeAt(0).toString(16).padStart(2, "0")).join("")}`;
}

export function aiConnectionRouterPluginKey(connection: { config?: Record<string, unknown> | null }): string | null {
  const router = connection.config?.aiRouter;
  return router && typeof router === "object" && "pluginKey" in router && typeof router.pluginKey === "string" ? router.pluginKey : null;
}

/** Stable, collision-free catalog identity across plugin reinstallations. */
export function aiProviderPluginSlug(pluginKey: string): string {
  return `ai-provider-${Array.from(pluginKey, (character) => character.charCodeAt(0).toString(16).padStart(2, "0")).join("")}`;
}