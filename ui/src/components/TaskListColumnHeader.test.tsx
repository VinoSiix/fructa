// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TaskListColumnHeader, resetTaskListColumnHeaderDndForTests } from "./TaskListColumnHeader";
import { allTaskListColumns } from "../lib/task-list";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

describe("TaskListColumnHeader", () => {
  afterEach(() => {
    resetTaskListColumnHeaderDndForTests();
    vi.clearAllMocks();
  });

  it("sorts and reorders natively while the drag tier stays unloaded", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const onSortChange = vi.fn();
    const onColumnOrderChange = vi.fn();

    try {
      await act(async () => {
        root.render(
          <TaskListColumnHeader sort={{ column: "task", direction: "ascending" }} onSortChange={onSortChange} onColumnOrderChange={onColumnOrderChange} />,
        );
      });

      const taskButton = container.querySelector<HTMLButtonElement>('[data-column="task"] button')!;
      expect(taskButton.hasAttribute("aria-roledescription")).toBe(false);
      expect(container.querySelector('[data-column="task"]')!.getAttribute("aria-sort")).toBe("ascending");

      await act(async () => {
        taskButton.click();
      });
      expect(onSortChange).toHaveBeenCalledWith({ column: "task", direction: "descending" });

      await act(async () => {
        taskButton.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", altKey: true, bubbles: true }));
      });
      expect(onColumnOrderChange).toHaveBeenCalledWith(["taskId", "task", ...allTaskListColumns.slice(2)]);

      // Native interactions must not pull the drag tier in.
      expect(taskButton.hasAttribute("aria-roledescription")).toBe(false);
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });

  it("arms the drag tier on pointer interaction", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(<TaskListColumnHeader onSortChange={vi.fn()} onColumnOrderChange={vi.fn()} />);
      });

      const taskIdButton = container.querySelector<HTMLButtonElement>('[data-column="taskId"] button')!;
      await act(async () => {
        taskIdButton.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
      });

      await vi.waitFor(() => {
        const after = container.querySelector<HTMLButtonElement>('[data-column="taskId"] button');
        expect(after?.getAttribute("aria-roledescription")).toBe("sortable");
        expect(after?.getAttribute("data-reorderable")).toBe("true");
        expect(after?.getAttribute("aria-keyshortcuts")).toBe("Alt+ArrowLeft Alt+ArrowRight");
      });
      expect(container.querySelector(".sr-only")?.textContent).toContain("Drag to reorder columns");
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });

  it("hands keyboard focus back to the same column when the drag tier swaps in", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(<TaskListColumnHeader onSortChange={vi.fn()} onColumnOrderChange={vi.fn()} />);
      });

      const before = container.querySelector<HTMLButtonElement>('[data-column="lastUpdated"] button')!;
      await act(async () => {
        before.focus();
      });

      await vi.waitFor(() => {
        const after = container.querySelector<HTMLButtonElement>('[data-column="lastUpdated"] button');
        expect(after?.getAttribute("aria-roledescription")).toBe("sortable");
        expect(document.activeElement).toBe(after);
      });
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });
});