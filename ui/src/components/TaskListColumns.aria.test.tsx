// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TaskListViewport } from "./TaskListColumns";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("TaskListViewport accessibility structure", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("keeps the table role owned rows separate from the scroll region, controls and footer", async () => {
    await act(async () => {
      root.render(
        <TaskListViewport
          controls={<button type="button">Columns</button>}
          footer={<button type="button">Show more tasks</button>}
        >
          <div role="row">
            <span role="columnheader">Task</span>
          </div>
          <div role="rowgroup" aria-label="Task group">
            <div role="row">
              <span role="cell">Task one</span>
            </div>
          </div>
        </TaskListViewport>,
      );
    });

    const region = container.querySelector('[role="region"][aria-label="Task list columns"]');
    const table = container.querySelector('[role="table"][aria-label="Task list"]');
    expect(region).not.toBeNull();
    expect(table).not.toBeNull();
    expect(region!.contains(table!)).toBe(true);
    expect(region!.getAttribute("role")).toBe("region");
    expect(table!.closest('[role="region"]')).toBe(region);
    expect(table!.querySelector('[role="region"]')).toBeNull();
    expect(table!.querySelector('[role="row"]')?.getAttribute("aria-label")).toBeNull();
    expect(Array.from(table!.children).every((child) => child.getAttribute("role") !== "button")).toBe(true);
    expect(table!.textContent).not.toContain("Columns");
    expect(table!.textContent).not.toContain("Show more tasks");
  });
});
