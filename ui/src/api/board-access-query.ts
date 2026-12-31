import { useQueryClient } from "@tanstack/react-query";
import type { BoardBootstrap } from "@fructa/shared";
import { accessApi, type CurrentBoardAccess } from "./access";
import { ApiError, detachInflightGet } from "./client";
import { queryKeys } from "../lib/queryKeys";
import { useBootstrapQuery } from "./bootstrap-query";
import { useAccountIdentity } from "./companies-query";
import { useResolvedViewerId } from "../hooks/useResolvedViewerId";

export type BoardAccessCacheValue = BoardBootstrap["boardAccess"] &
  Partial<Pick<CurrentBoardAccess, "source" | "memberships">>;

export function hasBoardAccessPermissions(
  value: BoardAccessCacheValue | undefined,
): boolean {
  return Boolean(
    value &&
      (value.isInstanceAdmin ||
        value.source === "local_implicit" ||
        Array.isArray(value.memberships)),
  );
}

async function readCurrentBoardAccess(
  userId: string | null,
  onAccountChanged: () => void,
): Promise<BoardAccessCacheValue> {
  // Path-only request coalescing must not join reads from two accounts.
  detachInflightGet("/cli-auth/me");
  const access = await accessApi.getCurrentBoardAccess();
  // The switch guard only means something when both sides assert an
  // identity: a viewer that has not resolved, or a read that omits the
  // field, is not an account change.
  if (userId !== null && access.userId != null && access.userId !== userId) {
    onAccountChanged();
    throw new ApiError("The signed-in account changed. Checking your session again.", 401, { code: "session_changed" });
  }
  return {
    userId: access.userId,
    isInstanceAdmin: access.isInstanceAdmin,
    companyIds: access.companyIds,
    ...(typeof access.source === "string" ? { source: access.source } : {}),
    ...(access.memberships !== undefined ? { memberships: access.memberships } : {}),
  };
}

export function boardAccessQueryOptions(
  userId: string | null,
  bootstrap: BoardBootstrap | undefined,
  updatedAt: number,
  onAccountChanged: () => void,
) {
  const initialData: BoardAccessCacheValue | undefined =
    userId && bootstrap?.userId === userId && bootstrap.boardAccess.userId === userId
      ? bootstrap.boardAccess
      : undefined;
  return {
    queryKey: [...queryKeys.access.currentBoardAccess, userId] as const,
    initialData,
    initialDataUpdatedAt: initialData ? updatedAt : undefined,
    queryFn: () => readCurrentBoardAccess(userId, onAccountChanged),
  };
}

export type BoardAccessQueryInput = {
  enabled?: boolean;
  staleTime?: number;
  refetchOnWindowFocus?: boolean;
};

/**
 * Shared `current-board-access` read for every board surface.
 *
 * The session already carries `boardBootstrap.boardAccess` for the same
 * account; adopting that snapshot through `useBootstrapQuery` keeps every
 * caller (attention gates, run ledger, structure, tools, …) from firing a
 * duplicate `/cli-auth/me` right after `/auth/get-session`. Once the session is
 * open the ordinary reader owns the entry again (invalidations/refetch).
 */
export function useBoardAccessQuery(options: BoardAccessQueryInput = {}) {
  const queryClient = useQueryClient();
  const account = useAccountIdentity();
  // Local-trusted boards without an explicit session user resolve to the
  // implicit local board through health (same identity rule as workspace prefs).
  const fallbackViewer = useResolvedViewerId({
    enabled: account.settled && account.userId === null,
  });
  const userId = account.userId ?? fallbackViewer.userId;
  const enabled = (options.enabled ?? true) && (account.settled || account.failed);
  const bootstrapAccess = account.bootstrap?.boardAccess;
  // Only an authoritative snapshot (instance admin, or a future bootstrap that
  // carries memberships/source) may answer client role gates. Non-admin
  // authenticated boards still read memberships from `/cli-auth/me`.
  const snapshot =
    enabled &&
    account.current &&
    userId &&
    account.bootstrap?.userId === userId &&
    bootstrapAccess?.userId === userId &&
    hasBoardAccessPermissions(bootstrapAccess)
      ? { identity: account.bootstrap, data: bootstrapAccess, updatedAt: account.updatedAt }
      : undefined;
  const onAccountChanged = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.auth.session });
  };
  return useBootstrapQuery<BoardAccessCacheValue>({
    queryKey: queryKeys.access.currentBoardAccess,
    queryFn: () => readCurrentBoardAccess(userId, onAccountChanged),
    enabled,
    ...(options.staleTime !== undefined ? { staleTime: options.staleTime } : {}),
    ...(options.refetchOnWindowFocus !== undefined ? { refetchOnWindowFocus: options.refetchOnWindowFocus } : {}),
  }, snapshot);
}
