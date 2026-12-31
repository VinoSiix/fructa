// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Issue } from "@fructa/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/api/client";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { SidePanelTabRecord } from "@/components/side-panel";
import {
  taskPanelAgentTasksTab,
  taskPanelRecordTab,
  writeTaskSidePanelState,
  type TaskSidePanelTabPayload,
} from "@/lib/task-side-panel-state";
import { TaskSidePanel } from "./TaskSidePanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Count module loads: a static import resolves the record panel (and with it
// RecordDetailContent + RecordRequirementsSection + RecordPrimitives) at
// test-graph load time; the lazy boundary must keep it unresolved until a
// record tab is actually mounted.
const recordPanel = vi.hoisted(() => ({ loads: 0 }));
vi.mock("./TaskRecordPanel", () => {
  recordPanel.loads += 1;
  return {
    TaskRecordPanel: ({ recordId }: { recordId: string }) => (
      <div data-testid="task-record-panel">{recordId}</div>
    ),
  };
});

vi.mock("@/lib/router", () => ({
  useLocation: () => ({ pathname: "/task", search: "", hash: "", state: null }),
  useNavigate: () => vi.fn(),
}));
vi.mock("@/plugins/slots", () => ({ PluginSlotMount: () => null }));
vi.mock("@/hooks/useAgentChatEnabled", () => ({ useAgentChatEnabled: () => ({ enabled: false }) }));
vi.mock("@/hooks/useCoordinatorWorkspaceEnabled", () => ({
  useCoordinatorWorkspaceEnabled: () => ({ enabled: false }),
}));
vi.mock("@/hooks/useTaskBrowsers", () => ({ useTaskBrowsers: () => ({ data: [] }) }));
vi.mock("@/hooks/useIssueDocuments", () => ({ useIssueDocuments: () => ({ data: [] }) }));
vi.mock("@/hooks/useIssuePlanDocument", () => ({ useIssuePlanDocument: () => ({ data: null }) }));

const issue = { id: "task", companyId: "company", identifier: "TASK-1", title: "Task" } as Issue;

let root: Root;
let container: HTMLDivElement;
let client: QueryClient;

function seed(tabs: SidePanelTabRecord<TaskSidePanelTabPayload>[]) {
  writeTaskSidePanelState("account", issue.companyId, issue.id, {
    state: { tabs, activeTabId: tabs[0]?.id ?? null },
    launcherOpen: false,
    userInteracted: true,
    autoPlanHandled: true,
    updatedAt: Date.now(),
  });
}

async function render() {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <TaskSidePanel
            issue={issue}
            accountScope="account"
            fileTabsEnabled={false}
            streamlinedTabs
            onUpdate={() => undefined}
          />
        </TooltipProvider>
      </QueryClientProvider>,
    );
  });
}

beforeEach(() => {
  recordPanel.loads = 0;
  window.localStorage.clear();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollTo = () => undefined;
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  vi.spyOn(api, "get").mockResolvedValue([]);
});

afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("TaskSidePanel lazy record panel", () => {
  it("renders a non-record tab without resolving the record panel module", async () => {
    seed([taskPanelAgentTasksTab()]);
    await render();
    expect(recordPanel.loads).toBe(0);
    expect(container.querySelector('[data-testid="task-record-panel"]')).toBeNull();
  });

  it("resolves and renders the record panel when a record tab is active", async () => {
    const tab = taskPanelRecordTab("rec-1", "Billing bug");
    seed([tab]);
    await render();
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="task-record-panel"]')?.textContent).toBe("rec-1");
    });
    expect(recordPanel.loads).toBe(1);
  });
});
