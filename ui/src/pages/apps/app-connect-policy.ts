import {
  appSourceConnectHref,
  appSourceResumeHref,
  resolveAppsConnectRouteKey,
  vercelConnectSourceHref,
} from "./app-connect-links";
import {
  APP_STORE_DEFINITIONS,
  appSupportsCatalogSetup,
  connectionMethodSupportsAutomaticOAuth,
  getAvailableConnectionMethods,
  getAppStoreDefinition,
  getConnectableAppDefinition,
  isPluginAppSlug,
  type AppDefinition,
} from "@fructa/shared";

export function appSupportsToolCatalogSetup(entry: AppDefinition | null | undefined): boolean {
  return Boolean(
    entry && appSupportsCatalogSetup({
      ...entry,
      methods: entry.methods.filter(
        (method) => (method.purpose ?? "tool") !== "channel" && method.transport !== "chat_sdk",
      ),
    }),
  );
}

export const MCP_DIRECT_OAUTH_CONNECT_SLUGS = APP_STORE_DEFINITIONS
  .filter((app) => getAvailableConnectionMethods(app).some((method) =>
    connectionMethodSupportsAutomaticOAuth(method)
  ))
  .map((app) => app.slug);

export function isMcpDirectOAuthConnectSlug(slug: string | null | undefined): boolean {
  return MCP_DIRECT_OAUTH_CONNECT_SLUGS.some((allowedSlug) => allowedSlug === slug);
}

export {
  appSourceConnectHref,
  appSourceResumeHref,
  resolveAppsConnectRouteKey,
  vercelConnectSourceHref,
};

export function canEnterAppsConnect(
  searchParams: URLSearchParams,
  { chatConnectorsEnabled = false }: { chatConnectorsEnabled?: boolean } = {},
): boolean {
  if (searchParams.get("aiLogin")?.trim()) return true;
  if (searchParams.get("byo") === "1") {
    // The old BYO discovery page has moved to the Connectors list. Keep only
    // exact custom-connection reconnects using this legacy query contract.
    return Boolean(
      searchParams.get("reconnect")?.trim()
      && searchParams.get("applicationId")?.trim()
      && searchParams.get("link")?.trim(),
    );
  }
  const source = searchParams.get("source") ?? "";
  if (["google", "google-ai", "gateway"].includes(source)) return true;
  // Router connectors are registered by installed plugins, not the static
  // catalog. AppsConnect resolves this reserved slug against the host gallery
  // before rendering the pool wizard; unknown/uninstalled routers show its
  // actionable unavailable state rather than bouncing back to the catalog.
  if (/^ai-router-(?:[a-f0-9]{2})+$/.test(source)) return true;
  // Plugin-provided AI providers follow the same reserved slug pattern:
  // AppsConnect resolves them against the host gallery and shows an actionable
  // unavailable state when the plugin is missing or disabled.
  if (/^ai-provider-(?:[a-f0-9]{2})+$/.test(source)) return true;
  // Plugin-provided connectors are resolved the same way: AppsConnect loads
  // the host gallery first and shows an unavailable state for a disabled
  // plugin instead of bouncing back to the catalog.
  if (isPluginAppSlug(source)) return true;
  const entry = getAppStoreDefinition(source);
  const alwaysAvailableChannel = source === "agentmail" || source === "github-code-review-bot" || source === "speko";
  const channelEnabled = alwaysAvailableChannel || chatConnectorsEnabled;
  if (
    !channelEnabled &&
    entry?.methods.some((method) => method.purpose === "channel") &&
    !entry.methods.some((method) => (method.purpose ?? "tool") !== "channel" && method.transport !== "chat_sdk")
  ) return false;
  // A retained connection may belong to a provider hidden from fresh catalog
  // setup. Admit only known providers here; the setup flow then proves the
  // exact reconnect or incomplete-draft target belongs to the selected company
  // and matches this provider before resolving the hidden definition.
  if (
    getConnectableAppDefinition(source)
    && (searchParams.get("reconnect")?.trim() || searchParams.get("resume")?.trim())
  ) return true;
  return channelEnabled ? appSupportsCatalogSetup(entry) : appSupportsToolCatalogSetup(entry);
}
