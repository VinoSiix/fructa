// @vitest-environment jsdom

import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LiveRunForIssue } from "../api/heartbeats";
import { AgentRunCard } from "./ActiveAgentsPanel";

vi.mock("./RunChatSurface", () => ({
  RunChatSurface: () => <div data-testid="run-chat-surface" />,
}));
vi.mock("@/lib/router", () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const run = {
  id: "run-1",
  agentId: "agent-1",
  agentName: "CodexCoder",
  status: "running",
  invocationSource: "on_demand",
  triggerDetail: "manual",
  startedAt: null,
  finishedAt: null,
  createdAt: "2026-12-25T10:00:00.000Z",
  adapterType: "codex_local",
  issueId: null,
} satisfies LiveRunForIssue;

describe("deferred run transcript surface", () => {
  let client: QueryClient;
  let container: HTMLDivElement;
  let root: Root | null;

  afterEach(() => {
    root?.unmount();
    root = null;
    container?.remove();
    client?.clear();
  });

  function renderCard(showTranscript: boolean) {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    flushSync(() => {
      root!.render(
        <QueryClientProvider client={client}>
          <AgentRunCard companyId="company-1" run={run} showTranscript={showTranscript} />
        </QueryClientProvider>,
      );
    });
  }

  it("never loads the transcript surface for run cards without transcripts", async () => {
    renderCard(false);
    // The default card renders without the surface — and nothing may pull the
    // chunk in the background just because a run card exists.
    expect(document.body.textContent).not.toContain("Loading transcript…");
    // Let any stray chunk load settle before asserting the surface never mounts.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.querySelector('[data-testid="run-chat-surface"]')).toBeNull();
  });

  it("shows a non-shifting fallback and loads the surface with its chunk when enabled", async () => {
    renderCard(true);
    // The fixed-height card suspends on the fallback while the chunk resolves.
    expect(document.body.textContent).toContain("Loading transcript…");
    expect(document.querySelector('[data-testid="run-chat-surface"]')).toBeNull();
    await vi.waitFor(() => {
      expect(document.querySelector('[data-testid="run-chat-surface"]')).not.toBeNull();
    });
    expect(document.body.textContent).not.toContain("Loading transcript…");
  });
});