import type { QueryClient } from "@tanstack/react-query";
import { accessApi } from "@/api/access";
import { activityApi } from "@/api/activity";
import { dashboardApi } from "@/api/dashboard";
import { issuesApi } from "@/api/issues";
import { queryKeys } from "./queryKeys";

// Single source of truth for the dashboard activity-feed page size: the route
// query and the App-level prefetch must build the same cache key or the
// prefetch silently misses and the feed refetches on mount.
// Fetch more than the ten entries shown so filtering internal events still
// leaves a useful summary.
export const DASHBOARD_ACTIVITY_LIMIT = 100;

export function dashboardActivityQueryKey(companyId: string) {
  return [...queryKeys.activity(companyId), { limit: DASHBOARD_ACTIVITY_LIMIT }] as const;
}

/**
 * Warm the dashboard's first-paint data as soon as company + identity resolve.
 *
 * The lazy Dashboard chunk renders ~300-700 ms after the shell already knows
 * the company, so every query it owns waits for that render. The recent-task
 * rows carry the dashboard's largest text (the LCP paint) and are sourced from
 * the issue index, so that index is prefetched too; the summary/directory
 * arrivals right after mount trigger re-render tasks that postpone the paint
 * by another 100-400 ms. Prefetching at company resolution lets the first
 * Dashboard commit render with warm data instead of streaming it in.
 *
 * The issue-index prefetch must reuse the route query's exact cache key
 * (`queryKeys.issues.listIndex`) and `projection: "index"` filter, or it
 * silently misses and the rows still wait for the lazy-chunk mount fetch.
 *
 * React Query dedupes the mount fetch when a prefetch is still in flight, and
 * the hot-path stale times (30 s) cover the gap when they finished. The
 * live-runs query is deliberately NOT prefetched: it is leader-only across
 * tabs, and a per-tab prefetch would undo that dedup.
 */
export function prefetchDashboardData(queryClient: QueryClient, companyId: string) {
  void queryClient.prefetchQuery({
    queryKey: dashboardActivityQueryKey(companyId),
    queryFn: () => activityApi.list(companyId, { limit: DASHBOARD_ACTIVITY_LIMIT }),
  });
  void queryClient.prefetchQuery({
    queryKey: queryKeys.dashboard(companyId),
    queryFn: () => dashboardApi.summary(companyId),
  });
  void queryClient.prefetchQuery({
    queryKey: queryKeys.access.companyUserDirectory(companyId),
    queryFn: ({ signal }) => accessApi.listUserDirectory(companyId, { signal }),
  });
  // The recent-task rows (the dashboard's largest text / LCP) render from the
  // issue index. Warm it at company resolution so the first Dashboard commit
  // has the titles instead of waiting for the lazy-chunk mount fetch.
  void queryClient.prefetchQuery({
    queryKey: queryKeys.issues.listIndex(companyId),
    queryFn: ({ signal }) => issuesApi.listCompact(companyId, { projection: "index" }, { signal }),
  });
}