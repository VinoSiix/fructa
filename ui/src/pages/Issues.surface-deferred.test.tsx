// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Issues } from "./Issues";

const inboxSurfaceMock = vi.hoisted(() => vi.fn());
const issuesListSurfaceMock = vi.hoisted(() => vi.fn());
// Each surface module import gates on the current test's promise so the Suspense
// fallback is observable before the lazy chunk "arrives".
const gate = vi.hoisted((): { promise: Promise<void>; resolve: null | (() => void) } => ({
  promise: Promise.resolve(),
  resolve: null,
}));
const navState = vi.hoisted(() => ({
  search: "",
  coordinatorEnabled: false,
  combinedInboxTasksEnabled: false,
}));

vi.mock("./Inbox", async () => {
  await gate.promise;
  return {
    Inbox: () => {
      inboxSurfaceMock();
      return <div>INBOX_SURFACE</div>;
    },
  };
});
vi.mock("../components/IssuesList", async () => {
  await gate.promise;
  return {
    IssuesList: () => {
      issuesListSurfaceMock();
      return <div>ISSUES_LIST_SURFACE</div>;
    },
  };
});
vi.mock("./CoordinatorTaskViews", () => ({
  CoordinatorTaskViews: () => <div>COORDINATOR_VIEWS</div>,
}));
vi.mock("../api/issues", () => ({
  issuesApi: { listCompact: vi.fn(async () => []) },
}));
vi.mock("../api/agents", () => ({
  agentsApi: { list: vi.fn(async () => []) },
}));
vi.mock("../api/heartbeats", () => ({
  heartbeatsApi: { liveRunsForCompany: vi.fn(async () => []) },
}));
vi.mock("@/lib/company-projects-query", () => ({
  companyProjectsQuery: (companyId: string) => ({
    queryKey: ["projects", companyId],
    queryFn: async () => [],
  }),
}));
vi.mock("../context/CompanyContext", () => ({
  useCompany: () => ({ selectedCompanyId: "company-1" }),
}));
vi.mock("../context/BreadcrumbContext", () => ({
  useBreadcrumbs: () => ({ setBreadcrumbs: vi.fn() }),
}));
vi.mock("../context/DesignSandboxContext", () => ({
  useDesignSandbox: () => false,
}));
vi.mock("../context/DialogContext", () => ({
  useDialogActions: () => ({ openNewIssue: vi.fn() }),
}));
vi.mock("../hooks/useStreamlinedUiEnabled", () => ({
  useStreamlinedUiEnabled: () => ({ enabled: true }),
}));
vi.mock("../hooks/useCombinedInboxTasksEnabled", () => ({
  useCombinedInboxTasksEnabled: () => ({ enabled: navState.combinedInboxTasksEnabled }),
}));
vi.mock("../hooks/useCoordinatorWorkspaceEnabled", () => ({
  useCoordinatorWorkspaceEnabled: () => ({
    enabled: navState.coordinatorEnabled,
    userId: "user-1",
    loaded: true,
  }),
}));
vi.mock("../hooks/useShowAgentCreatedTasks", () => ({
  useShowAgentCreatedTasks: () => true,
}));
vi.mock("../hooks/useTaskArchiveAction", () => ({
  useTaskArchiveAction: () => () => null,
}));
vi.mock("../hooks/useUpdateIssueMutation", () => ({
  useUpdateIssueMutation: () => ({ mutate: vi.fn() }),
}));
vi.mock("../hooks/usePageContentReady", () => ({
  usePageContentReady: () => undefined,
}));
vi.mock("../hooks/useInboxBadge", () => ({
  useInboxBadge: () => ({ inbox: 0 }),
}));
vi.mock("@/hooks/useSharedPolling", () => ({
  useSharedPollingQuery: () => ({ enabled: false, refetchInterval: false }),
  usePublishSharedQueryData: () => {},
}));
vi.mock("@/lib/router", () => ({
  useLocation: () => ({ pathname: "/issues", search: navState.search, hash: "" }),
  useNavigate: () => vi.fn(),
  useSearchParams: () => [new URLSearchParams(navState.search), vi.fn()],
}));

// React needs the act-environment flag under vitest jsdom, same as the other page tests.
const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;

describe("Tasks route defers the non-coordinator task surfaces", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  beforeEach(() => {
    onlineManager.setOnline(true);
    navState.search = "";
    navState.coordinatorEnabled = false;
    navState.combinedInboxTasksEnabled = false;
    inboxSurfaceMock.mockReset();
    issuesListSurfaceMock.mockReset();
    // Promise.withResolvers is ES2024; ui tsconfig lib is ES2023, so the executor form stays.
    let resolve!: () => void;
    gate.promise = new Promise<void>(resolver => {
      resolve = resolver;
    });
    gate.resolve = resolve;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  afterEach(async () => {
    onlineManager.setOnline(true);
    await act(async () => root.unmount());
    container.remove();
    queryClient.clear();
    if (gate.resolve) {
      gate.resolve();
      gate.resolve = null;
    }
  });

  it("never loads the list or inbox surface modules on the coordinator branch", async () => {
    navState.coordinatorEnabled = true;
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Issues />
        </QueryClientProvider>,
      );
    });
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    expect(container.textContent).toContain("COORDINATOR_VIEWS");
    expect(inboxSurfaceMock).not.toHaveBeenCalled();
    expect(issuesListSurfaceMock).not.toHaveBeenCalled();
  });

  it("lazy-loads the merged inbox surface behind a status fallback", async () => {
    navState.combinedInboxTasksEnabled = true;
    navState.search = "?view=mine";
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Issues />
        </QueryClientProvider>,
      );
    });
    expect(container.querySelector('[role="status"]')?.textContent).toBe("Loading tasks…");
    expect(inboxSurfaceMock).not.toHaveBeenCalled();
    await act(async () => {
      gate.resolve?.();
    });
    await vi.waitFor(() => expect(container.textContent).toContain("INBOX_SURFACE"));
    expect(inboxSurfaceMock).toHaveBeenCalledTimes(1);
  });

  it("lazy-loads the organization list surface behind a status fallback", async () => {
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Issues />
        </QueryClientProvider>,
      );
    });
    expect(container.querySelector('[role="status"]')?.textContent).toBe("Loading tasks…");
    expect(issuesListSurfaceMock).not.toHaveBeenCalled();
    await act(async () => {
      gate.resolve?.();
    });
    await vi.waitFor(() => expect(container.textContent).toContain("ISSUES_LIST_SURFACE"));
    expect(issuesListSurfaceMock).toHaveBeenCalledTimes(1);
  });
});