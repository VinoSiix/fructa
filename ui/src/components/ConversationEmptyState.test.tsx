// @vitest-environment jsdom
import { AGENT_ROLE_LABELS, type Agent } from "@fructa/shared";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ConversationEmptyState } from "./ConversationEmptyState";

vi.mock("@/lib/router", () => ({
  Link: ({ children, to, className }: { children: ReactNode; to: string; className?: string }) => (
    <a href={to} className={className}>{children}</a>
  ),
}));

function makeAgent(overrides: Partial<Agent> = {}): Agent {
  return {
    id: "agent-avery",
    companyId: "company-1",
    name: "Avery",
    role: "ceo",
    title: "Chief of Staff",
    status: "paused",
    urlKey: "avery-1",
    adapterType: "process",
    adapterConfig: {},
    runtimeConfig: {},
    permissions: {},
    ...overrides,
  } as Agent;
}

function renderEmpty(agent: Agent) {
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(<ConversationEmptyState agent={agent} />);
  return container;
}

describe("ConversationEmptyState", () => {
  it("shows the crew identity, real status, paused wait note, and profile link", () => {
    const container = renderEmpty(makeAgent());
    const root = container.querySelector('[data-testid="conversation-empty-state"]');
    expect(root).not.toBeNull();
    expect(root?.querySelector('[data-slot="agent-avatar"]')).not.toBeNull();
    expect(root?.textContent).toContain("Avery");
    expect(root?.textContent).toContain(AGENT_ROLE_LABELS.ceo);
    expect(root?.textContent).toContain("Chief of Staff");
    expect(root?.textContent).toContain("paused");
    expect(root?.textContent).toContain("No messages yet.");
    expect(root?.textContent).toContain("Messages will wait until you resume Avery.");
    expect(root?.querySelector("a")?.getAttribute("href")).toBe("/agents/avery-1");
    expect(root?.querySelector("a")?.textContent).toBe("Open profile");
  });

  it("invites an active crew member to start without a paused warning", () => {
    const container = renderEmpty(makeAgent({ status: "active", title: null, name: "Marmalade", role: "engineer" }));
    const root = container.querySelector('[data-testid="conversation-empty-state"]');
    expect(root?.textContent).toContain("Marmalade");
    expect(root?.textContent).toContain(AGENT_ROLE_LABELS.engineer);
    expect(root?.textContent).toContain("Ask a question or share what you’re working on below.");
    expect(root?.textContent).not.toContain("Messages will wait");
    expect(root?.textContent).not.toContain("Chief of Staff");
  });
});
