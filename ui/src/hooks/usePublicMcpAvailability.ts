import { useQuery } from "@tanstack/react-query";
import { healthApi } from "@/api/health";
import { queryKeys } from "@/lib/queryKeys";

/**
 * Public MCP management endpoints (`/api/mcp/setup`, `/api/mcp/connections`)
 * are only mounted and authorized on an authenticated deployment. Read the
 * app-wide health snapshot without issuing a request, so local trusted
 * installs never fire calls that would 404 and can show the sign-in copy.
 */
export function usePublicMcpAvailability(): { loaded: boolean; unsupported: boolean } {
  const health = useQuery({
    queryKey: queryKeys.health,
    queryFn: () => healthApi.get(),
    enabled: false,
  });
  return {
    loaded: health.data !== undefined,
    unsupported: health.data?.deploymentMode === "local_trusted",
  };
}
