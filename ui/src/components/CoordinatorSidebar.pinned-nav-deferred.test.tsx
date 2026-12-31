// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Agent, Issue, Project } from "@fructa/shared";
import { TooltipProvider } from "@/components/ui/tooltip";
import { queryKeys } from "@/lib/queryKeys";
import type { RecentTaskEntry } from "@/lib/recent-tasks";
import { CoordinatorSidebar } from "./CoordinatorSidebar";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const COMPANY_ID = "company-1";
const USER_ID = "user-1";
const PIN_STORAGE_KEY = `fructa.coordinator.pinned-nav.v1:${encodeURIComponent(USER_ID)}`;

const mockAgents: Agent[] = [
  {
    id: "agent-codie",
    companyId: COMPANY_ID,
    name: "Codie",
    urlKey: "codie",
    role: "engineer",
    title: "Engineer",
    icon: null,
    status: "idle",
    reportsTo: null,
    capabilities: null,
    adapterType: "claude_local",
    adapterConfig: {},
    runtimeConfig: {},
    budgetMonthlyCents: 0,
    spentMonthlyCents: 0,
    pauseReason: null,
    pausedAt: null,
    permissions: { canCreateAgents: false },
    lastHeartbeatAt: null,
    metadata: null,
    createdAt: new Date(1_000),
    updatedAt: new Date(1_000),
  },
];

const mockChats: Issue[] = [];
const mockRecentTasks: RecentTaskEntry[] = [];
const mockProjects: Project[] = [];

// The animated pinned nav is deferred behind React.lazy so the motion runtime
// stays off pin-less sidebar routes. The marker stands in for the chunk-backed
// rows so the test can observe when (and whether) the component mounts.
vi.mock("./CoordinatorPinnedNav", () => ({
  CoordinatorPinnedNav: () => <div data-testid="pinned-nav" />,
}));

vi.mock("@/context/CompanyContext", () => ({
  useCompany: () => ({
    selectedCompanyId: COMPANY_ID,
    selectedCompany: { id: COMPANY_ID, issuePrefix: "PAP", name: "Fructa" },
  }),
}));

vi.mock("@/context/DialogContext", () => ({
  useDialogActions: () => ({ openNewIssue: vi.fn() }),
}));

vi.mock("@/context/SidebarContext", () => ({
  useSidebar: () => ({ isMobile: false, setSidebarOpen: vi.fn() }),
}));

vi.mock("@/hooks/useAgentChatNavigation", () => ({
  useAgentChatNavigation: () => ({
    companyId: COMPANY_ID,
    userId: USER_ID,
    agents: { data: mockAgents },
    chats: { data: mockChats },
    session: { isSuccess: true },
  }),
}));

vi.mock("@/hooks/useCoordinatorAttentionCount", () => ({
  useCoordinatorAttentionCount: () => 0,
}));

vi.mock("@/hooks/useInboxMineIssues", () => ({
  useInboxMinePrefetchHandlers: () => ({}),
}));

vi.mock("@/hooks/useResponsibilitiesEnabled", () => ({
  useResponsibilitiesEnabled: () => ({ enabled: false }),
}));

vi.mock("@/hooks/useRecentTasks", () => ({
  useRecentTasks: () => ({
    entries: mockRecentTasks,
    pinnedTasks: [],
    storageKey: `recent:${COMPANY_ID}:${USER_ID}`,
  }),
}));

vi.mock("@/hooks/useRecentTaskOpenWarmup", () => ({
  useRecentTaskOpenWarmup: () => {},
}));

vi.mock("@/hooks/useIssueNavigationPrefetch", () => ({
  useIssueNavigationPrefetch: () => ({}),
}));

vi.mock("./SidebarCompanyMenu", () => ({
  SidebarCompanyMenu: () => <div data-testid="company-menu">Fructa</div>,
}));

describe("CoordinatorSidebar deferred pinned nav", () => {
  let container: HTMLDivElement;
  let root: Root | null = null;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    localStorage.clear();
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = null;
    container.remove();
    document.body.innerHTML = "";
    localStorage.clear();
    vi.clearAllMocks();
  });

  function renderSidebar(initialPath = "/PAP/issues") {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    queryClient.setQueryData(queryKeys.projects.list(COMPANY_ID, { includeArchived: true }), mockProjects);
    queryClient.setQueryData(queryKeys.instance.experimentalSettings, { enableRecords: false });
    root = createRoot(container);
    act(() => {
      root!.render(
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <MemoryRouter initialEntries={[initialPath]}>
              <Routes>
                <Route path="/:companyPrefix/*" element={<CoordinatorSidebar />} />
              </Routes>
            </MemoryRouter>
          </TooltipProvider>
        </QueryClientProvider>,
      );
    });
  }

  it("never mounts the pinned nav chunk while nothing is pinned", async () => {
    // Default pins are ["/apps"], which the sidebar filters out: the deferred
    // component must not even start loading for a pin-less profile.
    renderSidebar();
    // Let any stray chunk load settle before asserting the nav never mounts.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(container.querySelector('[data-testid="pinned-nav"]')).toBeNull();
  });

  it("mounts the pinned nav with its chunk once an item is pinned", async () => {
    localStorage.setItem(PIN_STORAGE_KEY, JSON.stringify([`agent-chat:${COMPANY_ID}:agent-codie`]));
    renderSidebar();
    // The sidebar renders without the nav while the chunk resolves.
    expect(container.querySelector('[data-testid="pinned-nav"]')).toBeNull();
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="pinned-nav"]')).not.toBeNull();
    });
  });
});