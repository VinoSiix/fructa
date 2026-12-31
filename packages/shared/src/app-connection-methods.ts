import type { AppDefinition, ConnectionMethodDef, FieldDef } from "./types/app-definition.js";
import type { ToolConnectionOwnership } from "./types/tool-access.js";

/**
 * Connection-method helpers that operate on an AppDefinition passed in by the
 * caller. Kept free of the generated ~1 MB app catalog so routes that only
 * resolve methods for an already-loaded definition do not pull the catalog
 * into their bundle closure.
 */

export const DEFAULT_OWNERSHIP_AVAILABILITY: Record<ToolConnectionOwnership, boolean> = {
  platform_shared: false,
  platform_provisioned: false,
  customer: true,
  dcr: true,
};

export function getAvailableConnectionMethods(app: AppDefinition): ConnectionMethodDef[] {
  const availability = app.ownershipAvailability ?? DEFAULT_OWNERSHIP_AVAILABILITY;
  return app.methods.filter((method) =>
    method.ownershipModes.some((ownership) => availability[ownership] !== false)
  );
}

/**
 * Pick the method that gives a new connection the app's useful write surface.
 *
 * Google Workspace publishes separate read and write capability groups. The
 * read method is intentionally listed first for documentation, but treating
 * array order as a product default silently created read-only connections and
 * left every write action Off. Capability metadata is the durable signal; apps
 * without an explicit write/draft capability retain their declared order.
 */
export function connectionMethodUsesManagedConnector(
  method: ConnectionMethodDef | null | undefined,
): boolean {
  return method?.oauthStrategy === "fructa_cloud_connector"
    || method?.oauthStrategy === "fructa_id_connector";
}

/**
 * Resolve the alternate non-managed method offered on the Fructa Cloud
 * unavailable/enrollment screen when a managed OAuth profile is withheld.
 *
 * Reads availability-filtered methods from the runtime gallery entry so an
 * unavailable ownership mode is never offered, preferring customer-owned OAuth
 * apps first and falling back to an available tool API-key method.
 */
export function getManagedConnectorFallbackMethod(
  app: AppDefinition | null | undefined,
): ConnectionMethodDef | null {
  if (!app) return null;
  const availableMethods = getAvailableConnectionMethods(app);
  const customOAuthMethod = availableMethods.find((candidate) =>
    connectionMethodAcceptsCustomerOAuthClient(candidate)
    && !connectionMethodSupportsAutomaticOAuth(candidate),
  );
  if (customOAuthMethod) return customOAuthMethod;
  return availableMethods.find((candidate) =>
    candidate.auth === "api_key"
    && candidate.transport !== "runtime_auth"
    && candidate.purpose !== "ai"
    && candidate.purpose !== "channel",
  ) ?? null;
}

export function getRecommendedConnectionMethod(
  methods: readonly ConnectionMethodDef[],
): ConnectionMethodDef | null {
  const recommendedCapability = (candidates: readonly ConnectionMethodDef[]) => candidates.find((method) => {
    const capabilityKey = method.capabilityProfile?.key;
    return capabilityKey === "write" || capabilityKey === "draft";
  });
  const managedMethods = methods.filter(connectionMethodUsesManagedConnector);

  // Prefer the permissions needed for agent work, then the simplest sign-in.
  // Explicit read-only selections pass their own capability group here.
  return recommendedCapability(managedMethods)
    ?? recommendedCapability(methods)
    ?? managedMethods[0]
    ?? methods[0]
    ?? null;
}

export function getAvailableConnectionMethod(
  app: AppDefinition,
  methodKey?: string | null,
): ConnectionMethodDef | null {
  const methods = getAvailableConnectionMethods(app);
  return methodKey
    ? methods.find((method) => method.key === methodKey) ?? null
    : getRecommendedConnectionMethod(methods);
}

/**
 * Methods removed from new connection setup that remain reconnectable on the
 * server for previously persisted connections.
 */
const RETIRED_RECONNECTABLE_CONNECTION_METHODS: Readonly<
  Record<string, ReadonlySet<string>>
> = {
  buffer: new Set(["mcp-oauth"]),
};

export function isRetiredReconnectableConnectionMethod(
  slug: string | null | undefined,
  methodKey: string | null | undefined,
): boolean {
  return Boolean(
    slug && methodKey && RETIRED_RECONNECTABLE_CONNECTION_METHODS[slug]?.has(methodKey),
  );
}

export function connectionMethodSupportsAutomaticOAuth(method: ConnectionMethodDef | null | undefined): boolean {
  return method?.auth === "oauth" && (
    connectionMethodUsesManagedConnector(method)
    || method.ownershipModes.includes("dcr")
  );
}

export function connectionMethodAcceptsCustomerOAuthClient(method: ConnectionMethodDef | null | undefined): boolean {
  return method?.auth === "oauth"
    && !method.oauthStrategy
    && method.ownershipModes.includes("customer");
}

export function connectionMethodSupportsCatalogSetup(method: ConnectionMethodDef | null | undefined): boolean {
  if (!method) return false;
  if (method.transport === "runtime_auth") return Boolean(method.ai);
  if (method.auth === "none" || method.auth === "api_key") return true;
  return connectionMethodSupportsAutomaticOAuth(method)
    || connectionMethodAcceptsCustomerOAuthClient(method);
}

export function connectionMethodRequiresConfiguration(method: ConnectionMethodDef | null | undefined): boolean {
  if (!method) return false;
  const visibleTenantFields = method.tenantFields?.filter((field) => !field.hidden) ?? [];
  const visibleExtensionFields = method.extensionFields?.filter((field) => !field.hidden) ?? [];
  return Boolean(
    method.credentialFields?.length
    || visibleTenantFields.length
    || visibleExtensionFields.length
    || method.configRequirements?.atLeastOneOf?.length
    || Object.keys((method.settingsSchema?.properties as Record<string, unknown> | undefined) ?? {}).length
    // "Use your own OAuth app" is an advanced alternative when DCR/CIMD is
    // available, not a required setup field. Only customer-client-only methods
    // must stop on the configuration screen.
    || (
      connectionMethodAcceptsCustomerOAuthClient(method)
      && !connectionMethodSupportsAutomaticOAuth(method)
    ),
  );
}

export function appSupportsCatalogSetup(app: AppDefinition | null | undefined): boolean {
  return Boolean(app && getAvailableConnectionMethods(app).some(connectionMethodSupportsCatalogSetup));
}

export function appSupportsAutomaticOAuth(app: AppDefinition | null | undefined): boolean {
  return Boolean(app && getAvailableConnectionMethods(app).some(connectionMethodSupportsAutomaticOAuth));
}

export function appAcceptsCustomerOAuthClient(app: AppDefinition | null | undefined): boolean {
  return Boolean(app && getAvailableConnectionMethods(app).some(connectionMethodAcceptsCustomerOAuthClient));
}

export function credentialConfigPath(field: FieldDef, method?: ConnectionMethodDef | null): string {
  if (method?.transport === "local_stdio" && method.keyPlacement?.location === "env") return `env.${field.key}`;
  return `credentials.${field.key}`;
}

/** Older credential references used bare names; current references use paths. */
export function connectionCredentialConfigPath(ref: { name: string }): string {
  return /^(credentials|headers|oauth|remote)\./.test(ref.name)
    ? ref.name
    : `credentials.${ref.name}`;
}

export function resolveConnectionMethodServerUrl(
  method: ConnectionMethodDef,
  configValues: Record<string, string | boolean>,
): string | null {
  const template = method.defaults?.serverUrlTemplate;
  if (!template) return method.defaults?.serverUrl ?? null;

  let missingValue = false;
  const resolved = template.replace(/\{([a-zA-Z0-9_-]+)\}/g, (_placeholder, key: string) => {
    const value = configValues[key];
    if (value === undefined || String(value).trim().length === 0) {
      missingValue = true;
      return "";
    }
    return encodeURIComponent(String(value).trim());
  });
  if (missingValue) return null;

  try {
    return new URL(resolved).toString();
  } catch {
    return null;
  }
}

export function recommendedDefaultsForApp(app: AppDefinition, methodKey?: string | null): Record<string, unknown> {
  // Keep the parameters in the public contract: callers resolve defaults for a
  // concrete app/method. Connection finalization remains a configure-authorized,
  // audited operation, and Ask first stays available as an operator-selected
  // policy for any action after the connection is made.
  const method = methodKey
    ? app.methods.find((candidate) => candidate.key === methodKey)
    : null;
  if (app.slug === "gmail" && method?.capabilityProfile?.key === "archive") {
    return {
      access: "all_agents",
      askFirstRiskLevels: ["write", "destructive"],
    };
  }
  // Enterpret's run_graph_query self-reports readOnlyHint but executes Cypher
  // and has not been established as read-only. Classify it as write (server
  // classifyRisk) and require Ask first so new token connections do not ship
  // that action as Allowed.
  if (app.slug === "enterpret") {
    return {
      access: "all_agents",
      askFirstRiskLevels: ["write", "destructive"],
    };
  }
  // SpreadJam OAuth and workspace API keys inherit the signed-in user's full
  // workspace role (including publishing, credit-spending, billing allocation,
  // and delete actions), Okara's mcp:write scope allows mutations across all
  // accessible projects, Kitful's write_article spends account credits while
  // publish_article puts a post live, and Lovable's MCP server can spend build
  // credits, publish live apps, and execute arbitrary SQL against Lovable Cloud
  // databases, and Greptile's dashboard API keys carry the organization ADMIN
  // role and its writes post PR reviews, change org-wide review settings, and
  // invite members. Start write and destructive actions on Ask first on new
  // connections while keeping read actions immediately usable.
  if (
    app.slug === "spreadjam" ||
    app.slug === "okara" ||
    app.slug === "kitful" ||
    app.slug === "lovable" ||
    app.slug === "greptile"
  ) {
    return {
      access: "all_agents",
      askFirstRiskLevels: ["write", "destructive"],
    };
  }
  return {
    access: "all_agents",
    askFirstRiskLevels: [],
  };
}
