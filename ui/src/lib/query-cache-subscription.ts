import type { QueryClient } from "@tanstack/react-query";

/**
 * Subscribe to React Query cache events for `useSyncExternalStore` consumers
 * whose snapshots are derived from cache state.
 *
 * TanStack Query notifies every cache listener synchronously while a new
 * `QueryObserver` is constructed during render. A listener invoked there can
 * schedule a store update for another mounted component mid-render, which
 * React reports as "Cannot update a component while rendering a different
 * component". Coalescing notifications into a microtask keeps updates prompt
 * while letting the current render finish first.
 */
export function subscribeQueryCacheDeferred(
  queryClient: QueryClient,
  listener: () => void,
): () => void {
  let active = true;
  let scheduled = false;
  const unsubscribe = queryClient.getQueryCache().subscribe(() => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      if (active) listener();
    });
  });
  return () => {
    active = false;
    unsubscribe();
  };
}
