import { describe, expect, it } from "vitest";
import type { Agent } from "@fructa/shared";
import { isAgentWakeOnDemandEnabled } from "./agent-chat-availability";

function agentWithRuntimeConfig(runtimeConfig: unknown): Pick<Agent, "runtimeConfig"> {
  return { runtimeConfig: runtimeConfig as Agent["runtimeConfig"] };
}

describe("isAgentWakeOnDemandEnabled", () => {
  it("defaults to enabled when heartbeat config is absent", () => {
    expect(isAgentWakeOnDemandEnabled(agentWithRuntimeConfig(null))).toBe(true);
    expect(isAgentWakeOnDemandEnabled(agentWithRuntimeConfig({}))).toBe(true);
    expect(isAgentWakeOnDemandEnabled(agentWithRuntimeConfig({ heartbeat: {} }))).toBe(true);
  });

  it("respects an explicit wakeOnDemand value over legacy flags", () => {
    expect(
      isAgentWakeOnDemandEnabled(
        agentWithRuntimeConfig({ heartbeat: { wakeOnDemand: false, wakeOnAssignment: true } }),
      ),
    ).toBe(false);
    expect(
      isAgentWakeOnDemandEnabled(
        agentWithRuntimeConfig({ heartbeat: { wakeOnDemand: true, wakeOnAssignment: false } }),
      ),
    ).toBe(true);
  });

  it("falls back to legacy per-trigger flags when wakeOnDemand is absent", () => {
    expect(
      isAgentWakeOnDemandEnabled(
        agentWithRuntimeConfig({ heartbeat: { wakeOnAssignment: false } }),
      ),
    ).toBe(false);
    expect(
      isAgentWakeOnDemandEnabled(
        agentWithRuntimeConfig({ heartbeat: { wakeOnAutomation: false } }),
      ),
    ).toBe(false);
  });
});
