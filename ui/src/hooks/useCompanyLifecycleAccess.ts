import { useMemo } from "react";
import type { BoardAccessSnapshot } from "@/api/access";
import { useBoardAccessQuery } from "@/api/board-access-query";

/**
 * Client mirror of the server's `company:archive` and `company:delete` checks.
 * The server is authoritative; this only avoids offering an action that would
 * end in a permission error. Both are false while the snapshot is unknown.
 */
export function companyLifecycleAccess(boardAccess: Pick<BoardAccessSnapshot, "source" | "isInstanceAdmin" | "memberships"> | undefined) {
  const unrestricted = boardAccess?.source === "local_implicit" || boardAccess?.isInstanceAdmin === true;
  const roles = new Map(boardAccess?.memberships
    ?.filter((item) => item.status === "active")
    .map((item) => [item.companyId, item.membershipRole]));
  return (companyId: string | null | undefined): { canArchive: boolean; canDelete: boolean } => {
    if (!companyId) return { canArchive: false, canDelete: false };
    if (unrestricted) return { canArchive: true, canDelete: true };
    const role = roles.get(companyId);
    return { canArchive: role === "owner" || role === "admin", canDelete: role === "owner" };
  };
}

/** `accessFor` takes the company, because the organizations list shows many at once. */
export function useCompanyLifecycleAccess() {
  const { data, isSuccess } = useBoardAccessQuery({ staleTime: 30_000 });
  const accessFor = useMemo(() => companyLifecycleAccess(data), [data]);
  return { isKnown: isSuccess, accessFor };
}
