// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startEarlyAgentChatBootstrapForRedirect } from "./early-agent-chat-bootstrap";
import { EARLY_AGENT_CHAT_BOOTSTRAP_GLOBAL } from "./issue-detail-preload-events";

type Holder = Record<string, unknown>;

function globalEntry() {
  return (window as unknown as Holder)[EARLY_AGENT_CHAT_BOOTSTRAP_GLOBAL] as
    | {
        prefix: string;
        agentRef: string;
        startedAt?: number;
        promise: Promise<unknown>;
      }
    | undefined;
}

function jsonResponse(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) };
}

describe("startEarlyAgentChatBootstrapForRedirect", () => {
  beforeEach(() => {
    delete (window as unknown as Holder)[EARLY_AGENT_CHAT_BOOTSTRAP_GLOBAL];
  });

  afterEach(() => {
    delete (window as unknown as Holder)[EARLY_AGENT_CHAT_BOOTSTRAP_GLOBAL];
    vi.unstubAllGlobals();
  });

  it("registers the global with an uppercased prefix and resolves the ok response body", async () => {
    const payload = { companyId: "company-1", userId: "user-1", agentRef: "sage", agent: { id: "agent-1" }, chat: null, bootstrap: null };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, payload));
    vi.stubGlobal("fetch", fetchMock);

    startEarlyAgentChatBootstrapForRedirect("kes", "sage");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/companies/by-prefix/kes/chats/sage/bootstrap",
      { credentials: "include", headers: { Accept: "application/json" } },
    );
    const entry = globalEntry();
    expect(entry).toBeDefined();
    expect(entry!.prefix).toBe("KES");
    expect(entry!.agentRef).toBe("sage");
    expect(typeof entry!.startedAt).toBe("number");
    await expect(entry!.promise).resolves.toEqual(payload);
  });

  it("encodes the prefix and ref into the request URL", () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
    vi.stubGlobal("fetch", fetchMock);

    startEarlyAgentChatBootstrapForRedirect("KES", "my agent/x");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/companies/by-prefix/KES/chats/my%20agent%2Fx/bootstrap",
      { credentials: "include", headers: { Accept: "application/json" } },
    );
  });

  it("marks 401/403 refusals for the consume path and nulls other failures", async () => {
    const refusals = [401, 403] as const;
    for (const status of refusals) {
      delete (window as unknown as Holder)[EARLY_AGENT_CHAT_BOOTSTRAP_GLOBAL];
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(status, { error: "nope" })));
      startEarlyAgentChatBootstrapForRedirect("KES", "sage");
      await expect(globalEntry()!.promise).resolves.toEqual({ __earlyBootstrapHttpStatus: status });
    }
    delete (window as unknown as Holder)[EARLY_AGENT_CHAT_BOOTSTRAP_GLOBAL];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(500, null)));
    startEarlyAgentChatBootstrapForRedirect("KES", "sage");
    await expect(globalEntry()!.promise).resolves.toBeNull();

    delete (window as unknown as Holder)[EARLY_AGENT_CHAT_BOOTSTRAP_GLOBAL];
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    startEarlyAgentChatBootstrapForRedirect("KES", "sage");
    await expect(globalEntry()!.promise).resolves.toBeNull();
  });

  it("never replaces a fetch already in flight", () => {
    const existing = { prefix: "KES", agentRef: "other", startedAt: 1, promise: Promise.resolve(null) };
    (window as unknown as Holder)[EARLY_AGENT_CHAT_BOOTSTRAP_GLOBAL] = existing;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    startEarlyAgentChatBootstrapForRedirect("KES", "sage");

    expect((window as unknown as Holder)[EARLY_AGENT_CHAT_BOOTSTRAP_GLOBAL]).toBe(existing);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("is a no-op when fetch is unavailable", () => {
    vi.stubGlobal("fetch", undefined);
    expect(() => startEarlyAgentChatBootstrapForRedirect("KES", "sage")).not.toThrow();
    expect(globalEntry()).toBeUndefined();
  });
});