// @vitest-environment jsdom

import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { McpConnection } from "@fructa/shared";
import { ApiError } from "@/api/client";
import { queryKeys } from "@/lib/queryKeys";
import {
  AssistantConnection,
  useAssistantConnections,
} from "./AssistantConnection";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const mocks = vi.hoisted(() => ({
  connections: vi.fn(),
  setup: vi.fn(),
  revoke: vi.fn(),
}));

vi.mock("@/api/publicMcp", () => ({
  publicMcpApi: {
    connections: mocks.connections,
    setup: mocks.setup,
    revoke: mocks.revoke,
  },
}));

vi.mock("@/context/CompanyContext", () => ({
  useCompany: () => ({
    selectedCompanyId: "company-1",
    selectedCompany: { id: "company-1", name: "Fructa Co", issuePrefix: "FLT", logoUrl: null },
  }),
}));

vi.mock("@/context/BreadcrumbContext", () => ({
  useBreadcrumbs: () => ({ setBreadcrumbs: vi.fn() }),
}));

vi.mock("@/lib/router", () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) =>
    createElement("a", { href: to, ...props }, children),
}));

function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function seedHealth(client: QueryClient, deploymentMode: "local_trusted" | "authenticated") {
  client.setQueryData(queryKeys.health, { status: "ok", deploymentMode });
}

function mount(client: QueryClient, node: ReactNode) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root: Root = createRoot(host);
  flushSync(() => {
    root.render(createElement(QueryClientProvider, { client }, node));
  });
  return {
    host,
    unmount: () => {
      flushSync(() => root.unmount());
      host.remove();
    },
  };
}

async function settle(ms = 10) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

function connection(overrides: Partial<McpConnection>): McpConnection {
  return {
    id: "conn-1",
    companyId: "company-1",
    clientName: "Codex",
    companyName: "Fructa Co",
    scopes: ["fructa:write"],
    createdAt: "2026-12-22T00:00:00.000Z",
    revokedAt: null,
    ...overrides,
  };
}

describe("useAssistantConnections availability", () => {
  afterEach(() => {
    mocks.connections.mockReset();
    mocks.setup.mockReset();
    mocks.revoke.mockReset();
  });

  function mountProbe(client: QueryClient) {
    let latest: {
      loaded: boolean;
      isPending: boolean;
      view: { kind: string };
      unavailableReason: "auth" | "not_found" | null;
      rows: McpConnection[];
    } | undefined;
    function Probe() {
      const connections = useAssistantConnections();
      latest = {
        loaded: connections.loaded,
        isPending: connections.isPending,
        view: { kind: connections.view.kind },
        unavailableReason: connections.unavailableReason,
        rows: connections.rows,
      };
      return null;
    }
    const mounted = mount(client, createElement(Probe));
    return { ...mounted, latest: () => latest };
  }

  it("skips the management request on local trusted installs and reports unavailable", async () => {
    const client = makeClient();
    seedHealth(client, "local_trusted");
    const probe = mountProbe(client);
    try {
      await settle();
      expect(mocks.connections).not.toHaveBeenCalled();
      expect(probe.latest()?.loaded).toBe(true);
      expect(probe.latest()?.isPending).toBe(false);
      expect(probe.latest()?.view.kind).toBe("ready");
      expect(probe.latest()?.unavailableReason).toBe("auth");
      expect(probe.latest()?.rows).toEqual([]);
    } finally {
      probe.unmount();
    }
  });

  it("loads and filters active assistant connections on an authenticated instance", async () => {
    const client = makeClient();
    seedHealth(client, "authenticated");
    mocks.connections.mockResolvedValue([
      connection({ id: "conn-1" }),
      connection({ id: "conn-other-company", companyId: "company-2" }),
      connection({ id: "conn-revoked", revokedAt: "2026-12-22T01:00:00.000Z" }),
      connection({ id: "conn-agent", scopes: ["fructa:agent"] }),
    ]);
    const probe = mountProbe(client);
    try {
      await settle();
      expect(mocks.connections).toHaveBeenCalledTimes(1);
      expect(probe.latest()?.loaded).toBe(true);
      expect(probe.latest()?.unavailableReason).toBeNull();
      expect(probe.latest()?.rows.map((row) => row.id)).toEqual(["conn-1"]);
    } finally {
      probe.unmount();
    }
  });

  it("treats a 404 management route as unavailable instead of a failed list", async () => {
    const client = makeClient();
    seedHealth(client, "authenticated");
    mocks.connections.mockRejectedValue(new ApiError("API route not found", 404, { error: "API route not found" }));
    const probe = mountProbe(client);
    try {
      await settle(20);
      expect(probe.latest()?.loaded).toBe(true);
      expect(probe.latest()?.isPending).toBe(false);
      expect(probe.latest()?.view.kind).toBe("ready");
      expect(probe.latest()?.unavailableReason).toBe("not_found");
      expect(probe.latest()?.rows).toEqual([]);
    } finally {
      probe.unmount();
    }
  });

  it("still surfaces a real server failure", async () => {
    const client = makeClient();
    seedHealth(client, "authenticated");
    mocks.connections.mockRejectedValue(new ApiError("Internal error", 500, { error: "Internal error" }));
    const probe = mountProbe(client);
    try {
      await settle(20);
      expect(probe.latest()?.view.kind).toBe("error");
      expect(probe.latest()?.unavailableReason).toBeNull();
      expect(probe.latest()?.loaded).toBe(false);
    } finally {
      probe.unmount();
    }
  });

  it("renders the sign-in copy instead of connection errors on a local trusted page", async () => {
    const client = makeClient();
    seedHealth(client, "local_trusted");
    const page = mount(client, createElement(AssistantConnection));
    try {
      await settle();
      const text = page.host.textContent ?? "";
      expect(text).toContain("Sign in to connect an assistant.");
      expect(text).not.toContain("Couldn’t load your connections");
      expect(text).not.toContain("Loading assistant setup");
      expect(mocks.setup).not.toHaveBeenCalled();
      expect(mocks.connections).not.toHaveBeenCalled();
    } finally {
      page.unmount();
    }
  });
});
