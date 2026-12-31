// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoardDialogs } from "./BoardDialogs";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const mockWhenPageSettlesOnIntent = vi.fn();

vi.mock("../lib/when-page-settles", () => ({
  whenPageSettlesOnIntent: (queryClient: unknown, start: () => void) => {
    mockWhenPageSettlesOnIntent(queryClient, start);
    return () => {};
  },
}));

const mockDialogState = {
  newIssueOpen: false,
  newProjectOpen: false,
  newGoalOpen: false,
  newAgentOpen: false,
};

const mockDialogActions = {
  closeNewIssue: vi.fn(),
  closeNewProject: vi.fn(),
  closeNewGoal: vi.fn(),
  closeNewAgent: vi.fn(),
};

const newIssueRendered = vi.fn();

vi.mock("../context/DialogContext", () => ({
  useDialogState: () => mockDialogState,
  useDialogActions: () => mockDialogActions,
}));

vi.mock("./GitHubStarPrompt", () => ({
  GitHubStarPrompt: () => null,
}));

vi.mock("./NewIssueDialog", () => ({
  NewIssueDialog: () => {
    newIssueRendered();
    return <div data-testid="lazy-new-issue-dialog">New Issue Dialog</div>;
  },
}));

describe("BoardDialogs", () => {
  beforeEach(() => {
    mockDialogState.newIssueOpen = false;
    mockDialogState.newProjectOpen = false;
    mockDialogState.newGoalOpen = false;
    mockDialogState.newAgentOpen = false;
    newIssueRendered.mockClear();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("defers loading NewIssueDialog until newIssueOpen is requested", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    try {
      await act(async () => {
        root.render(<BoardDialogs />);
      });

      expect(newIssueRendered).not.toHaveBeenCalled();
      expect(container.querySelector('[data-testid="lazy-new-issue-dialog"]')).toBeNull();

      mockDialogState.newIssueOpen = true;
      await act(async () => {
        root.render(<BoardDialogs />);
      });

      expect(newIssueRendered).toHaveBeenCalledTimes(1);
      expect(container.querySelector('[data-testid="lazy-new-issue-dialog"]')).not.toBeNull();
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });

  it("schedules post-paint idle + intent warmup of NewIssueDialog via whenPageSettlesOnIntent", async () => {
    const queryClient = new QueryClient();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <BoardDialogs />
          </QueryClientProvider>,
        );
      });

      expect(mockWhenPageSettlesOnIntent).toHaveBeenCalledTimes(1);
      expect(mockWhenPageSettlesOnIntent.mock.calls[0]?.[0]).toBe(queryClient);
      expect(newIssueRendered).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });
});
