// @vitest-environment jsdom
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { BoardBootstrap } from "@fructa/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useBoardAccessQuery } from "./board-access-query";
import { queryKeys } from "../lib/queryKeys";

const mocks = vi.hoisted(() => ({ session: vi.fn(), readAccess: vi.fn(), health: vi.fn() }));
vi.mock("@/api/auth", () => ({ authApi: { getSession: mocks.session } }));
vi.mock("@/api/access", () => ({ accessApi: { getCurrentBoardAccess: mocks.readAccess } }));
vi.mock("@/api/health", () => ({ healthApi: { get: mocks.health } }));

const bootstrap = (userId: string, companyIds: string[] = [`company-${userId}`]): BoardBootstrap => ({
  userId,
  companies: [],
  boardAccess: { userId, isInstanceAdmin: true, companyIds },
});
const session = (userId: string, boot: BoardBootstrap = bootstrap(userId)) => ({
  user: { id: userId },
  boardBootstrap: boot,
});

let rendered: { data?: { companyIds: string[] }; isLoading: boolean; isError: boolean } | undefined;
let mountEnabled = true;
function Probe() {
  const access = useBoardAccessQuery({ enabled: mountEnabled, staleTime: 30_000 });
  rendered = access;
  return <span>{access.data ? access.data.companyIds.join(",") : access.isError ? "error" : "pending"}</span>;
}

async function flush() {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => window.setTimeout(resolve, 0));
  flushSync(() => {});
}

describe("useBoardAccessQuery", () => {
  let root: Root;
  let container: HTMLDivElement;
  let client: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    rendered = undefined;
    mountEnabled = true;
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(() => {
    flushSync(() => root.unmount());
    client.clear();
    container.remove();
  });

  async function mount() {
    flushSync(() => root.render(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    ));
    await flush();
  }

  it("publishes the session bootstrap snapshot without reading /cli-auth/me", async () => {
    mocks.session.mockResolvedValue(session("local-board", bootstrap("local-board", ["c1", "c2"])));
    await mount();
    expect(mocks.readAccess).not.toHaveBeenCalled();
    expect(client.getQueryData(queryKeys.access.currentBoardAccess)).toEqual({
      userId: "local-board",
      isInstanceAdmin: true,
      companyIds: ["c1", "c2"],
    });
    expect(rendered?.data?.companyIds).toEqual(["c1", "c2"]);
    expect(container.textContent).toBe("c1,c2");

    mocks.readAccess.mockResolvedValue({ userId: "local-board", isInstanceAdmin: false, companyIds: ["fresh"] });
    await client.invalidateQueries({ queryKey: queryKeys.access.currentBoardAccess });
    await flush();
    expect(mocks.readAccess).toHaveBeenCalledTimes(1);
    expect(rendered?.data?.companyIds).toEqual(["fresh"]);
  });

  it("waits for the session before fetching instead of racing /cli-auth/me", async () => {
    let finish!: (value: ReturnType<typeof session>) => void;
    mocks.session.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    await mount();
    expect(mocks.readAccess).not.toHaveBeenCalled();
    finish(session("one", bootstrap("one", ["seeded"])));
    await flush();
    expect(mocks.readAccess).not.toHaveBeenCalled();
    expect(rendered?.data?.companyIds).toEqual(["seeded"]);
  });

  it("ignores a bootstrap for another account and lets the ordinary reader fetch", async () => {
    mocks.session.mockResolvedValue(session("one", bootstrap("two")));
    mocks.readAccess.mockResolvedValue({ userId: "one", isInstanceAdmin: false, companyIds: ["mine"] });
    await mount();
    expect(mocks.readAccess).toHaveBeenCalledTimes(1);
    expect(rendered?.data?.companyIds).toEqual(["mine"]);
  });

  it("keeps the ordinary reader for a non-admin bootstrap that lacks memberships", async () => {
    const nonAdmin = bootstrap("member");
    nonAdmin.boardAccess.isInstanceAdmin = false;
    mocks.session.mockResolvedValue(session("member", nonAdmin));
    mocks.readAccess.mockResolvedValue({
      userId: "member",
      isInstanceAdmin: false,
      companyIds: ["company-member"],
      source: "session",
      memberships: [{ companyId: "company-member", membershipRole: "operator", status: "active" }],
    });
    await mount();
    expect(mocks.readAccess).toHaveBeenCalledTimes(1);
    expect(rendered?.data).toMatchObject({
      userId: "member",
      memberships: [{ companyId: "company-member", membershipRole: "operator", status: "active" }],
    });
  });

  it("re-seeds when the verified session switches accounts, and stays idle when disabled", async () => {
    mocks.session.mockResolvedValue(session("one", bootstrap("one", ["a"])));
    await mount();
    expect(container.textContent).toBe("a");

    client.setQueryData(queryKeys.auth.session, session("two", bootstrap("two", ["b"])));
    await flush();
    expect(client.getQueryData(queryKeys.access.currentBoardAccess)).toMatchObject({
      userId: "two",
      companyIds: ["b"],
    });
    expect(mocks.readAccess).not.toHaveBeenCalled();

    mountEnabled = false;
    await mount();
    expect(mocks.readAccess).not.toHaveBeenCalled();
  });
});
