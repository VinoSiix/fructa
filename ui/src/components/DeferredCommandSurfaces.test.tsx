// @vitest-environment jsdom

import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Agent } from "@fructa/shared";
import { Command } from "@/components/ui/command";
import { AgentChatPicker } from "./AgentChatPicker";
import { ToolbarSearch } from "./ToolbarSearch";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const agents = [
  { id: "a1", name: "Chief of Staff", role: "ceo", status: "active", companyId: "company-1" },
] as Agent[];

describe("deferred command surfaces", () => {
  let container: HTMLDivElement;
  let root: Root | null;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    root?.unmount();
    root = null;
    container.remove();
  });

  it("lazy-loads the agent list chunk when the picker dialog opens", async () => {
    flushSync(() => {
      root!.render(<AgentChatPicker agents={agents} open onOpenChange={() => {}} onSelect={() => {}} />);
    });
    // The dialog shell renders immediately; the cmdk list arrives with its chunk.
    expect(document.body.textContent).toContain("Chat with an agent");
    await vi.waitFor(() => {
      expect(document.querySelector('input[placeholder="Search by name or role…"]')).not.toBeNull();
    });
    expect(document.querySelector("input[cmdk-input]")).not.toBeNull();
    expect(document.body.textContent).toContain("Chief of Staff");
  });

  it("lazy-loads the cmdk field variant only for the command prop", async () => {
    flushSync(() => {
      root!.render(
        <Command>
          <ToolbarSearch command query="" onQueryChange={() => {}} label="Search chats" placeholder="Search chats" />
        </Command>,
      );
    });
    await vi.waitFor(() => {
      expect(document.querySelector('input[aria-label="Search chats"][cmdk-input]')).not.toBeNull();
    });
  });

  it("keeps the plain field variant free of cmdk", async () => {
    flushSync(() => {
      root!.render(<ToolbarSearch query="" onQueryChange={() => {}} label="Search chats" placeholder="Search chats" />);
    });
    expect(container.querySelector('input[aria-label="Search chats"]')).not.toBeNull();
    // Let any stray lazy chunk resolve before asserting the absence.
    await vi.waitFor(() => {
      expect(container.querySelector('input[aria-label="Search chats"]')).not.toBeNull();
    });
    expect(container.querySelector("[cmdk-input]")).toBeNull();
  });
});