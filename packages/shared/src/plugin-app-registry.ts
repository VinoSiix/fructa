import type { AppDefinition } from "./types/app-definition.js";

/**
 * Connector types contributed by enabled plugins (see `plugin-apps.ts`). The
 * host replaces the whole set whenever it reads plugin state, and the board UI
 * replaces it from each gallery response, so a disabled plugin's apps drop out
 * of every lookup. Slugs are namespaced, so this set can never shadow a
 * built-in app.
 *
 * Deliberately free of any import of the generated built-in catalog
 * (`app-definitions.generated.ts`): runtime consumers that only touch the
 * registry (such as the UI's tools API client) must not drag the full
 * app-definition JSON catalog into their bundle graph.
 */
let pluginAppDefinitions = new Map<string, AppDefinition>();

export function setPluginAppDefinitions(definitions: readonly AppDefinition[]): void {
  pluginAppDefinitions = new Map(definitions.filter((app) => app.plugin).map((app) => [app.slug, app]));
}

export function listPluginAppDefinitions(): AppDefinition[] {
  return [...pluginAppDefinitions.values()];
}

export function getPluginAppDefinition(slug: string): AppDefinition | undefined {
  return pluginAppDefinitions.get(slug);
}

export function hasPluginAppDefinition(slug: string): boolean {
  return pluginAppDefinitions.has(slug);
}