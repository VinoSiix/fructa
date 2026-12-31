// @vitest-environment jsdom

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useCachedQueryData } from "./useCachedQueryData";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("useCachedQueryData", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mount(client: QueryClient, key: readonly unknown[]) {
    let latest: unknown;
    function Probe() {
      latest = useCachedQueryData(key);
      return null;
    }
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    flushSync(() => {
      root.render(createElement(QueryClientProvider, { client }, createElement(Probe)));
    });
    return {
      data: () => latest,
      unmount: () => {
        flushSync(() => root.unmount());
        host.remove();
      },
    };
  }

  it("follows cache writes from the owner and survives invalidations without logging", async () => {
    const client = new QueryClient();
    const key = ["probe", "company-1", "snapshot"] as const;
    const first = { value: 1 };
    client.setQueryData(key, first);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const probe = mount(client, key);
    try {
      expect(probe.data()).toBe(first);
      await act(async () => {
        await client.invalidateQueries({ queryKey: key });
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(errorSpy.mock.calls.map((args) => args.map(String).join(" ")).join("\n")).not.toContain("No queryFn");
      expect(probe.data()).toBe(first);

      const second = { value: 2 };
      client.setQueryData(key, second);
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(probe.data()).toEqual(second);
    } finally {
      probe.unmount();
    }
  });

  it("stays empty when invalidated before any owner writes data", async () => {
    const client = new QueryClient();
    const key = ["probe", "empty"] as const;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const probe = mount(client, key);
    try {
      await act(async () => {
        await client.invalidateQueries({ queryKey: key });
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(probe.data()).toBeUndefined();
      expect(errorSpy.mock.calls.map((args) => args.map(String).join(" ")).join("\n")).not.toContain("No queryFn");
    } finally {
      probe.unmount();
    }
  });
});
