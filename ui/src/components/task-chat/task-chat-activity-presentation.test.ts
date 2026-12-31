import { describe, expect, it } from "vitest";
import type { TaskChatProviderActivityItem } from "./task-chat-model";
import { providerActivityPresentation } from "./task-chat-activity-presentation";

function providerItem(family: TaskChatProviderActivityItem["family"], details: Array<{ label: string; value: string }>): TaskChatProviderActivityItem {
  return {
    id: "activity-1",
    kind: "protocol",
    surface: "provider_activity",
    family,
    eventType: family === "delegation" ? "delegation.message.completed" : "tool.execution.completed",
    status: "completed",
    title: "Delegation",
    details,
    steps: [],
    links: [],
    children: [],
  };
}

describe("providerActivityPresentation named agent rows", () => {
  it("names the messaged agent on an agent-family tool row", () => {
    const presentation = providerActivityPresentation(providerItem("tool_execution", [
      { label: "Name", value: "send_message" },
      { label: "Subject", value: "Strawberry" },
    ]));
    expect(presentation.runningLabel).toBe("Messaging Strawberry");
    expect(presentation.completedLabel).toBe("Messaged Strawberry");
    expect(presentation.agentName).toBe("Strawberry");
  });

  it("keeps the generic row when the subject is an id rather than a name", () => {
    const presentation = providerActivityPresentation(providerItem("tool_execution", [
      { label: "Name", value: "send_message" },
      { label: "Subject", value: "toolu_01AbCdEf" },
    ]));
    expect(presentation.completedLabel).toBe("Messaged a subagent");
    expect(presentation.agentName).toBeUndefined();
  });

  it("names the agent on delegation message rows", () => {
    const presentation = providerActivityPresentation(providerItem("delegation", [
      { label: "Action", value: "message" },
      { label: "Agent", value: "Strawberry" },
    ]));
    expect(presentation.runningLabel).toBe("Messaging Strawberry");
    expect(presentation.completedLabel).toBe("Messaged Strawberry");
    expect(presentation.failedLabel).toBe("Couldn't message Strawberry");
    expect(presentation.agentName).toBe("Strawberry");
  });
});