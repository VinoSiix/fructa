// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { BoardDialogs } from "./BoardDialogs";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const mockWhenPageSettlesOnIntent = vi.fn();

vi.mock("../lib/when-page-settles", () => ({
  whenPageSettlesOnIntent: (queryClient: unknown, start: () => void) => {
    mockWhenPageSettlesOnIntent(queryClient, start);
    return () => {};
  },
}));

vi.mock("../context/DialogContext", () => ({
  useDialogState: () => ({
    newIssueOpen: false,
    newProjectOpen: false,
    newGoalOpen: false,
    newAgentOpen: false,
  }),
  useDialogActions: () => ({
    closeNewIssue: vi.fn(),
    closeNewProject: vi.fn(),
    closeNewGoal: vi.fn(),
    closeNewAgent: vi.fn(),
  }),
}));

vi.mock("./GitHubStarPrompt", () => ({
  GitHubStarPrompt: () => null,
}));

vi.mock("./NewIssueDialog", () => {
  throw new TypeError("Failed to fetch dynamically imported module: https://example.test/assets/NewIssueDialog.js");
});

async function flushRejections() {
  for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("BoardDialogs background warmup", () => {
  it("does not leave an unhandled rejection when the NewIssueDialog chunk fails to load", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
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
      const start = mockWhenPageSettlesOnIntent.mock.calls[0]?.[1] as (() => void) | undefined;
      expect(start).toBeTypeOf("function");

      await act(async () => {
        start!();
        await flushRejections();
      });

      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off("unhandledRejection", unhandled);
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });
});
