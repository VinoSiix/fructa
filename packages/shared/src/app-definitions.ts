import { APP_DEFINITIONS } from "./app-definitions.generated.js";
import { getPluginAppDefinition, hasPluginAppDefinition } from "./plugin-app-registry.js";
import { APP_STORE_HIDDEN_SLUGS, CONNECTABLE_APP_SLUGS, isConnectableAppSlug } from "./app-catalog-slugs.js";
import type { AppDefinition } from "./types/app-definition.js";

// Re-exported so catalog consumers keep importing both sets from this module.
export { APP_STORE_HIDDEN_SLUGS, CONNECTABLE_APP_SLUGS, isConnectableAppSlug };

// Re-exported so existing consumers keep importing method helpers from here;
// catalog-free consumers can import them from `app-connection-methods.ts`.
export {
  DEFAULT_OWNERSHIP_AVAILABILITY,
  appAcceptsCustomerOAuthClient,
  appSupportsAutomaticOAuth,
  appSupportsCatalogSetup,
  connectionCredentialConfigPath,
  connectionMethodAcceptsCustomerOAuthClient,
  connectionMethodRequiresConfiguration,
  connectionMethodSupportsAutomaticOAuth,
  connectionMethodSupportsCatalogSetup,
  connectionMethodUsesManagedConnector,
  credentialConfigPath,
  getAvailableConnectionMethod,
  getAvailableConnectionMethods,
  getManagedConnectorFallbackMethod,
  getRecommendedConnectionMethod,
  isRetiredReconnectableConnectionMethod,
  recommendedDefaultsForApp,
  resolveConnectionMethodServerUrl,
} from "./app-connection-methods.js";

export const CONNECTABLE_APP_DEFINITIONS = APP_DEFINITIONS.filter((app) =>
  CONNECTABLE_APP_SLUGS.has(app.slug)
);

export const APP_STORE_DEFINITIONS = CONNECTABLE_APP_DEFINITIONS.filter((app) =>
  !APP_STORE_HIDDEN_SLUGS.has(app.slug)
);

export function getConnectableAppDefinition(slug: string): AppDefinition | null {
  return CONNECTABLE_APP_DEFINITIONS.find((app) => app.slug === slug) ?? getPluginAppDefinition(slug) ?? null;
}

export function getAppStoreDefinition(slug: string): AppDefinition | null {
  return APP_STORE_DEFINITIONS.find((app) => app.slug === slug) ?? getPluginAppDefinition(slug) ?? null;
}

export function isAppStoreVisibleSlug(slug: string | null | undefined): boolean {
  return Boolean(slug && ((!APP_STORE_HIDDEN_SLUGS.has(slug) && CONNECTABLE_APP_SLUGS.has(slug)) || hasPluginAppDefinition(slug)));
}

function wildcardPatternToRegExp(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`, "i");
}

export function getAppDefinitionForUrl(
  link: string,
  definitions: readonly AppDefinition[] = CONNECTABLE_APP_DEFINITIONS,
): AppDefinition | null {
  let normalized: string;
  try {
    normalized = new URL(link.trim()).toString();
  } catch {
    return null;
  }
  return definitions.find((app) =>
    app.urlPatterns.some((pattern) => wildcardPatternToRegExp(pattern).test(normalized))
  ) ?? null;
}
