// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("Tabs accessibility wiring", () => {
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

  it("does not point aria-controls at unmounted tab panels", async () => {
    await act(async () => {
      root.render(
        <Tabs defaultValue="one" onValueChange={vi.fn()}>
          <TabsList>
            <TabsTrigger value="one">One</TabsTrigger>
            <TabsTrigger value="two">Two</TabsTrigger>
          </TabsList>
          <TabsContent value="one">Panel one</TabsContent>
          <TabsContent value="two">Panel two</TabsContent>
        </Tabs>,
      );
    });

    const triggers = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    expect(triggers).toHaveLength(2);
    for (const trigger of triggers) {
      expect(trigger.hasAttribute("aria-controls")).toBe(false);
    }
    const panel = container.querySelector('[role="tabpanel"]');
    expect(panel).not.toBeNull();
    expect(panel!.getAttribute("aria-labelledby")).toBe(triggers[0]!.id);
  });
});
