import {
  connectionMethodUsesManagedConnector,
  getRecommendedConnectionMethod,
  type AppDefinition,
  type ConnectionMethodDef,
} from "@fructa/shared";

export function recommendedSetupConnectionMethod(
  methods: readonly ConnectionMethodDef[],
): ConnectionMethodDef | null {
  // PAP-659 C1: every connector arrives with a method already chosen.
  // `getRecommendedConnectionMethod` already ranks managed/one-click OAuth over
  // customer-owned OAuth over API keys, and write/draft capability over read;
  // this used to throw that ranking away for multi-method apps and ask the
  // operator instead. The alternates are still reachable, in the Advanced
  // disclosure, so nothing became unavailable — it just stopped blocking.
  return getRecommendedConnectionMethod(methods);
}

export function recommendedManagedConnectorMethod(
  entry: AppDefinition | null | undefined,
): ConnectionMethodDef | null {
  return recommendedSetupConnectionMethod(
    entry
      ? entry.methods.filter(
          (candidate) =>
            (candidate.purpose ?? "tool") === "tool" &&
            connectionMethodUsesManagedConnector(candidate),
        )
      : [],
  );
}

/**
 * Resolve the connection method the setup flow starts from. A managed
 * connector is recommended only when this instance can actually use it
 * (Cloud, or enrolled with Fructa Cloud); a self-hosted, un-enrolled
 * instance falls through to its local method so the connect flow works
 * without reaching Fructa Cloud.
 */
export function resolveInitialConnectionMethod(input: {
  methods: readonly ConnectionMethodDef[];
  requestedMethodKey?: string | null;
  requestedAi?: { provider: string; mode?: string; method?: string } | null;
  requestedDefinitionUsesManagedConnector: boolean;
  requestedEntryAdvertisesManagedConnector: boolean;
  managedConnectorUsable: boolean;
  fullRequestedDefinition: AppDefinition | null | undefined;
}): ConnectionMethodDef | null {
  const explicitMethod = input.methods.find((candidate) => input.requestedAi
    ? candidate.ai?.provider === input.requestedAi.provider
      && (!("mode" in input.requestedAi) || input.requestedAi.mode !== "responsible_user")
      && candidate.ai.method === input.requestedAi.method
    : candidate.key === input.requestedMethodKey);
  return explicitMethod ?? (
    input.requestedDefinitionUsesManagedConnector
      && !input.requestedEntryAdvertisesManagedConnector
      && input.managedConnectorUsable
      ? recommendedManagedConnectorMethod(input.fullRequestedDefinition)
      : null
  ) ?? recommendedSetupConnectionMethod(input.methods);
}