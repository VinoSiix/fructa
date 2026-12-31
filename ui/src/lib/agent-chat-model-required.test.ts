import { describe, expect, it } from "vitest";
import { agentNeedsModelToChat } from "./agent-chat-availability";

describe("agentNeedsModelToChat", () => {
  it("blocks placeholder agents without a model", () => {
    expect(agentNeedsModelToChat({ adapterType: "process", adapterConfig: {}, metadata: { setupAdapterPending: true } })).toBe(true);
    expect(agentNeedsModelToChat({ adapterType: "fructa_runner", adapterConfig: { provider: "acpx", acpxAgent: "antigravity" }, metadata: { setupAdapterPending: true } })).toBe(true);
  });

  it("allows agents with a connected model or an explicitly configured process", () => {
    expect(agentNeedsModelToChat({ adapterType: "fructa_runner", adapterConfig: { model: "local/test" }, metadata: { setupAdapterPending: false } })).toBe(false);
    expect(agentNeedsModelToChat({ adapterType: "fructa_runner", adapterConfig: { model: "local/test" }, metadata: { setupAdapterPending: true } })).toBe(false);
    expect(agentNeedsModelToChat({ adapterType: "process", adapterConfig: { command: "echo" }, metadata: { setupAdapterPending: false } })).toBe(false);
    expect(agentNeedsModelToChat({ adapterType: "claude_local", adapterConfig: {}, metadata: { setupAdapterPending: true } })).toBe(false);
  });
});
