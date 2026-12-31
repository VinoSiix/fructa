import { QueryClient } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { subscribeQueryCacheDeferred } from "./query-cache-subscription";

it("coalesces cache notifications into a microtask instead of notifying during the caller's render/update", async () => {
  const client = new QueryClient();
  const listener = vi.fn();
  const unsubscribe = subscribeQueryCacheDeferred(client, listener);

  client.setQueryData(["one"], 1);
  client.setQueryData(["two"], 2);
  client.invalidateQueries({ queryKey: ["one"] });

  expect(listener).not.toHaveBeenCalled();
  await Promise.resolve();
  expect(listener).toHaveBeenCalledTimes(1);

  await Promise.resolve();
  client.setQueryData(["three"], 3);
  expect(listener).toHaveBeenCalledTimes(1);
  await Promise.resolve();
  expect(listener).toHaveBeenCalledTimes(2);

  unsubscribe();
  client.setQueryData(["four"], 4);
  await Promise.resolve();
  expect(listener).toHaveBeenCalledTimes(2);
  client.clear();
});

it("does not notify after unsubscribe even when a notification was already queued", async () => {
  const client = new QueryClient();
  const listener = vi.fn();
  const unsubscribe = subscribeQueryCacheDeferred(client, listener);

  client.setQueryData(["queued"], 1);
  unsubscribe();
  await Promise.resolve();

  expect(listener).not.toHaveBeenCalled();
  client.clear();
});
