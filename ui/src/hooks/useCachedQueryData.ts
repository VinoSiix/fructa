import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";

/**
 * Reads data another owner keeps in the query cache (`prefetchQuery` /
 * `setQueryData`) without ever starting a request for it.
 *
 * `enabled: false` alone still refetches when the key is invalidated, because
 * the mounted observer is active. Without a `queryFn` TanStack then logs a
 * missing-queryFn error; returning the cached value keeps the snapshot intact
 * instead.
 */
export function useCachedQueryData<T>(queryKey: QueryKey): T | undefined {
  const queryClient = useQueryClient();
  const { data } = useQuery<T | null>({
    queryKey,
    queryFn: () => queryClient.getQueryData<T>(queryKey) ?? null,
    enabled: false,
  });
  return data ?? undefined;
}
