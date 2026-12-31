// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Agent } from "@fructa/shared";
import { MemoryRouter } from "@/lib/router";
import { AgentWakeDisabledNotice } from "./AgentWakeDisabledNotice";

const api = vi.hoisted(() => ({
  update: vi.fn(),
}));

vi.mock("@/api/agents", () => ({ agentsApi: { update: api.update } }));
vi.mock("@/context/ToastContext", () => ({
  useToastActions: () => ({ pushToast: vi.fn() }),
}));
vi.mock("@/context/CompanyContext", () => ({
  useCompany: () => ({
    selectedCompany: { id: "company-1", issuePrefix: "FIF" },
    selectedCompanyId: "company-1",
    companies: [{ id: "company-1", issuePrefix: "FIF" }],
  }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function makeAgent(runtimeConfig: unknown): Agent {
  return {
    id: "agent-rue",
    companyId: "company-1",
    name: "Rue",
    urlKey: "rue",
    role: "general",
    status: "idle",
    runtimeConfig,
  } as Agent;
}

describe("AgentWakeDisabledNotice", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  beforeEach(() => {
    api.update.mockReset();
    api.update.mockResolvedValue({});
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    queryClient.clear();
  });

  function render(agent: Agent) {
    act(() => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={["/FIF/chats/rue"]}>
            <AgentWakeDisabledNotice agent={agent} />
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
  }

  it("explains the silent no-reply and links to runtime settings", () => {
    render(
      makeAgent({
        heartbeat: { enabled: false, wakeOnDemand: false, maxConcurrentRuns: 20 },
      }),
    );

    expect(container.textContent).toContain("Rue won’t wake on demand.");
    expect(container.textContent).toContain("New messages won’t start a run");
    const settingsLink = container.querySelector<HTMLAnchorElement>("a[href]");
    expect(settingsLink?.getAttribute("href")).toBe("/FIF/agents/rue/runtime");
  });

  it("turns wake on demand on while preserving the rest of the runtime config", async () => {
    render(
      makeAgent({
        debug: { trace: true },
        heartbeat: { enabled: false, wakeOnDemand: false, maxConcurrentRuns: 20 },
      }),
    );

    const turnOn = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Turn on"),
    );
    expect(turnOn).not.toBeUndefined();
    await act(async () => {
      turnOn?.click();
    });

    expect(api.update).toHaveBeenCalledExactlyOnceWith(
      "agent-rue",
      {
        runtimeConfig: {
          debug: { trace: true },
          heartbeat: { enabled: false, wakeOnDemand: true, maxConcurrentRuns: 20 },
        },
      },
      "company-1",
    );
  });

  it("renders nothing when the agent already wakes on demand", () => {
    render(makeAgent({ heartbeat: { wakeOnDemand: true } }));
    expect(container.textContent).toBe("");
  });
});
