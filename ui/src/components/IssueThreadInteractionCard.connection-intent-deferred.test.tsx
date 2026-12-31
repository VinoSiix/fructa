// @vitest-environment jsdom

import { type ReactNode } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IssueThreadInteractionCard } from "./IssueThreadInteractionCard";
import { TaskChatCompactInteractionCard } from "./task-chat/TaskChatCompactInteractionCard";
import {
  issueThreadInteractionFixtureMeta,
  pendingConnectionAccessInteraction,
} from "../fixtures/issueThreadInteractionFixtures";

// Both thread cards defer the connection-intent body behind React.lazy so the
// connection setup chunk (and the motion runtime it carries) stays off routes
// that never render a connection card. The counter and the marker stand in for
// the chunk-backed body: the counter proves the module is not evaluated until
// a connection card renders (a static import would evaluate it during this
// file's own import phase), and the marker proves the body mounts with it.
const mockConnectionBody = vi.hoisted(() => ({ evaluations: 0 }));

vi.mock("@/features/connections/ConnectionIntentInteractionBody", () => {
  mockConnectionBody.evaluations += 1;
  return {
    ConnectionIntentInteractionBody: () => <div data-testid="connection-intent-body" />,
  };
});

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function mount(card: ReactNode) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(card);
  });
  return container;
}

afterEach(() => {
  if (root) act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

describe("thread cards' deferred connection body", () => {
  it("never evaluates the connection body module before a connection card renders", async () => {
    // Let any stray chunk load settle before asserting the body never mounts.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockConnectionBody.evaluations).toBe(0);
  });

  it("mounts the connection body with its chunk on the thread card", async () => {
    const host = mount(
      <IssueThreadInteractionCard
        currentUserId={issueThreadInteractionFixtureMeta.currentUserId}
        interaction={pendingConnectionAccessInteraction}
      />,
    );
    // The card renders without the body while the chunk resolves.
    expect(host.querySelector('[data-testid="connection-intent-body"]')).toBeNull();
    await vi.waitFor(() => {
      expect(host.querySelector('[data-testid="connection-intent-body"]')).not.toBeNull();
    });
    expect(mockConnectionBody.evaluations).toBeGreaterThan(0);
  });

  it("mounts the connection body with its chunk on the compact card", async () => {
    const host = mount(
      <TaskChatCompactInteractionCard
        currentUserId={issueThreadInteractionFixtureMeta.currentUserId}
        interaction={pendingConnectionAccessInteraction}
      />,
    );
    expect(host.querySelector('[data-testid="connection-intent-body"]')).toBeNull();
    await vi.waitFor(() => {
      expect(host.querySelector('[data-testid="connection-intent-body"]')).not.toBeNull();
    });
    expect(mockConnectionBody.evaluations).toBeGreaterThan(0);
  });
});