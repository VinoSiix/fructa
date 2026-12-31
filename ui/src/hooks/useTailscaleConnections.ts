import { useQuery } from "@tanstack/react-query";
import { tailscaleApi } from "@/api/tailscale";
import { useBoardAccessQuery } from "@/api/board-access-query";

export const tailscaleConnectionsKey = (companyId: string | null) => ["tailscale-connections", companyId] as const;

export function useTailscaleConnections(companyId: string | null) {
  const access = useBoardAccessQuery({ enabled: Boolean(companyId), staleTime: 30_000 });
  const canManage = access.data?.source === "local_implicit" || access.data?.isInstanceAdmin === true;
  const connections = useQuery({
    queryKey: tailscaleConnectionsKey(companyId),
    queryFn: () => tailscaleApi.list(companyId!),
    enabled: Boolean(companyId) && canManage,
    staleTime: 30_000,
  });
  return { ...connections, data: canManage ? connections.data : undefined, canManage, access };
}
