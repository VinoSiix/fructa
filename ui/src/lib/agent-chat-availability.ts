import type { Agent } from "@fructa/shared";

/**
 * Mirrors the server's heartbeat wake policy (`isHeartbeatWakeOnDemandEnabled`):
 * explicit `wakeOnDemand` wins, legacy per-trigger flags fill in when it is
 * absent, and an agent with no heartbeat config wakes on demand by default.
 */
export function isAgentWakeOnDemandEnabled(
  agent: Pick<Agent, "runtimeConfig">,
): boolean {
  const runtime =
    agent.runtimeConfig !== null &&
    typeof agent.runtimeConfig === "object" &&
    !Array.isArray(agent.runtimeConfig)
      ? (agent.runtimeConfig as Record<string, unknown>)
      : null;
  const heartbeat =
    runtime?.heartbeat !== null &&
    typeof runtime?.heartbeat === "object" &&
    !Array.isArray(runtime.heartbeat)
      ? (runtime.heartbeat as Record<string, unknown>)
      : null;
  if (!heartbeat) return true;
  const wake =
    heartbeat.wakeOnDemand ??
    heartbeat.wakeOnAssignment ??
    heartbeat.wakeOnOnDemand ??
    heartbeat.wakeOnAutomation;
  return typeof wake === "boolean" ? wake : true;
}

export const CONNECT_MODEL_TO_CHAT = "Connect a model to start chatting";

/** Onboarding created this agent with a placeholder and no model has been connected. */
export function agentNeedsModelToChat(
  agent: Partial<Pick<Agent, "metadata" | "adapterType" | "adapterConfig" | "runtimeConfig">> | null | undefined,
): boolean {
  if (!agent || agent.metadata?.setupAdapterPending !== true) return false;
  // Saving from the runtime page can configure a real adapter without clearing
  // the placeholder flag. Unlock chat once that configuration is present.
  if (agent.adapterType && agent.adapterType !== "process") {
    const model = agent.adapterConfig?.model;
    if (typeof model === "string" && model.trim()) return false;
    const runtime = agent.runtimeConfig as Record<string, unknown> | null | undefined;
    if (runtime && typeof runtime === "object" && runtime.aiConnection) return false;
    if (agent.adapterType !== "fructa_runner") return false;
  }
  return true;
}
