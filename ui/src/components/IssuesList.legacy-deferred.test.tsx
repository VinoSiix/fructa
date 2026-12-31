// @vitest-environment jsdom

import type { ComponentProps, ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Issue } from "@fructa/shared";
import { queryKeys } from "@/lib/queryKeys";
import { IssuesList } from "./IssuesList";

const settings = vi.hoisted(() => ({ streamlined: true }));

vi.mock("./LegacyIssuesList", () => ({
  IssuesList: () => <div data-testid="legacy-issues-list" />,
}));
vi.mock("@/api/issues", () => ({
  issuesApi: {
    listCompact: vi.fn(() => Promise.resolve([] as Issue[])),
    listLabels: vi.fn(() => Promise.resolve([])),
  },
}));
vi.mock("@/context/CompanyContext", () => ({ useCompany: () => ({ selectedCompanyId: "company-1" }) }));
vi.mock("@/context/DialogContext", () => ({ useDialogActions: () => ({ openNewIssue: () => {} }) }));
vi.mock("@/hooks/useStreamlinedUiEnabled", () => ({ useStreamlinedUiEnabled: () => ({ enabled: settings.streamlined }) }));
vi.mock("@/hooks/useShowAgentCreatedTasks", () => ({ useShowAgentCreatedTasks: () => false }));
vi.mock("@/hooks/useWarmTaskDetailCode", () => ({ useWarmTaskDetailCode: () => {} }));
vi.mock("@/hooks/useIssueRowDetails", () => ({ useIssueRowDetails: () => ({ enrichIssueRow: (issue: Issue) => issue }) }));
vi.mock("@/lib/router", () => ({ useNavigate: () => vi.fn(), Link: ({ children }: { children: ReactNode }) => <a>{children}</a> }));

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const listProps: ComponentProps<typeof IssuesList> = {
  issues: [],
  agents: [],
  projects: [],
  viewStateKey: "legacy-deferred-test",
  onUpdateIssue: () => {},
  pagedIssuesProvided: true,
};

describe("deferred legacy issues list", () => {
  let client: QueryClient;
  let container: HTMLDivElement;
  let root: Root | null;

  afterEach(() => {
    root?.unmount();
    root = null;
    container?.remove();
    client?.clear();
    settings.streamlined = true;
  });

  function renderList() {
    localStorage.setItem(
      "legacy-deferred-test:company-1",
      JSON.stringify({ viewMode: "list", groupBy: "none", nestingEnabled: false }),
    );
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(queryKeys.auth.session, { user: { id: "user-1" } });
    client.setQueryData(queryKeys.access.companyUserDirectory("company-1"), { users: [] });
    client.setQueryData(queryKeys.instance.experimentalSettings, {
      enableIsolatedWorkspaces: false,
      enableExternalObjects: false,
    });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    flushSync(() => {
      root!.render(
        <QueryClientProvider client={client}>
          <IssuesList {...listProps} />
        </QueryClientProvider>,
      );
    });
  }

  it("never loads the legacy list chunk on the default streamlined path", async () => {
    settings.streamlined = true;
    renderList();
    // Let any stray chunk load settle before asserting the legacy list never mounts.
    await vi.dynamicImportSettled();
    expect(container.querySelector('[data-testid="legacy-issues-list"]')).toBeNull();
  });

  it("shows the tasks skeleton and loads the legacy list with its chunk when opted out", async () => {
    settings.streamlined = false;
    renderList();
    // The opt-out branch suspends on the shared issues-list skeleton while the chunk resolves.
    expect(container.querySelector('[role="status"][aria-label="Loading tasks"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="legacy-issues-list"]')).toBeNull();
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="legacy-issues-list"]')).not.toBeNull();
    });
    expect(container.querySelector('[role="status"][aria-label="Loading tasks"]')).toBeNull();
  });
});