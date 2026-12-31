// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLUGIN_REPLAY_WORK_CONTENT_ENABLED_ATTRIBUTE as WORK_CONTENT_ATTRIBUTE } from "./plugin-replay-bridge";
import { ReplayWorkContentGate } from "./replay-work-content-gate";

const getSessionMock = vi.hoisted(() => vi.fn());

vi.mock("@/api/auth", () => ({
  authApi: { getSession: () => getSessionMock() },
}));

// Replace the heavy visibility module with a marker so the tests observe the
// gate's mount decision — the decision that gates the lazy chunk fetch —
// without the real component's queries. The presence case below proves the
// marker harness detects mounting, so the absence assertions are not vacuous.
// The factory imports react dynamically: vi.mock factories are hoisted above
// the file's static imports, so a module-scope binding is not safe to reference.
vi.mock("./replay-work-content", async () => {
  const React = await import("react");
  return {
    ReplayWorkContentVisibility: () =>
      React.createElement("div", { "data-testid": "replay-work-content-mounted" }),
  };
});

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

async function flushReact() {
  await act(async () => {
    await Promise.resolve();
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  });
}

describe("ReplayWorkContentGate", () => {
  let container: HTMLDivElement;
  let queryClient: QueryClient;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    document.documentElement.removeAttribute(WORK_CONTENT_ATTRIBUTE);
  });

  afterEach(() => {
    container.remove();
    document.body.innerHTML = "";
    document.documentElement.removeAttribute(WORK_CONTENT_ATTRIBUTE);
    vi.clearAllMocks();
  });

  async function renderGate() {
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <ReplayWorkContentGate />
        </QueryClientProvider>,
      );
    });
    await flushReact();
    await flushReact();
    return root;
  }

  function mountedMarker() {
    return container.querySelector('[data-testid="replay-work-content-mounted"]');
  }

  it("stays closed when the session answers null", async () => {
    getSessionMock.mockResolvedValue(null);

    const root = await renderGate();

    expect(mountedMarker()).toBeNull();
    root.unmount();
  });

  it("stays closed when the session carries no browser analytics (the default install)", async () => {
    getSessionMock.mockResolvedValue({
      session: { id: "s1", userId: "u1" },
      user: { id: "u1", email: "a@b.com", name: "Jane", image: null },
      browserAnalytics: null,
    });

    const root = await renderGate();

    expect(mountedMarker()).toBeNull();
    root.unmount();
  });

  it("stays closed when replay is enabled but work content is not", async () => {
    getSessionMock.mockResolvedValue({
      session: { id: "s1", userId: "u1" },
      user: { id: "u1", email: "a@b.com", name: "Jane", image: null },
      browserAnalytics: {
        token: "t", apiHost: "https://a.example", uiHost: null, environment: "prod",
        stackId: "s1", replayEnabled: true, replayWorkContentEnabled: false,
      },
    });

    const root = await renderGate();

    expect(mountedMarker()).toBeNull();
    root.unmount();
  });

  it("mounts the visibility component when the session enables replay work content", async () => {
    getSessionMock.mockResolvedValue({
      session: { id: "s1", userId: "u1" },
      user: { id: "u1", email: "a@b.com", name: "Jane", image: null },
      browserAnalytics: {
        token: "t", apiHost: "https://a.example", uiHost: null, environment: "prod",
        stackId: "s1", replayEnabled: true, replayWorkContentEnabled: true,
      },
    });

    const root = await renderGate();

    expect(mountedMarker()).not.toBeNull();
    root.unmount();
  });

  it("mounts on a plugin work-content attribute without session flags, and unmounts when it is removed", async () => {
    getSessionMock.mockResolvedValue(null);

    const root = await renderGate();
    expect(mountedMarker()).toBeNull();

    await act(async () => {
      document.documentElement.setAttribute(WORK_CONTENT_ATTRIBUTE, "1");
    });
    await flushReact();
    expect(mountedMarker()).not.toBeNull();

    await act(async () => {
      document.documentElement.removeAttribute(WORK_CONTENT_ATTRIBUTE);
    });
    await flushReact();
    expect(mountedMarker()).toBeNull();
    root.unmount();
  });

  it("stays closed without crashing when the session read fails", async () => {
    getSessionMock.mockRejectedValue(new Error("offline"));

    const root = await renderGate();

    expect(mountedMarker()).toBeNull();
    root.unmount();
  });
});