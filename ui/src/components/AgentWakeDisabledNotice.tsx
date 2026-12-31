import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Agent } from "@fructa/shared";
import { BellOff } from "lucide-react";
import { agentsApi } from "@/api/agents";
import { useToastActions } from "@/context/ToastContext";
import { queryKeys } from "@/lib/queryKeys";
import { agentUrl } from "@/lib/utils";
import { Link } from "@/lib/router";
import { Button } from "@/components/ui/button";
import { InlineBanner } from "./InlineBanner";
import { isAgentWakeOnDemandEnabled } from "@/lib/agent-chat-availability";

function withWakeOnDemand(runtimeConfig: unknown): Record<string, unknown> {
  const current =
    runtimeConfig !== null &&
    typeof runtimeConfig === "object" &&
    !Array.isArray(runtimeConfig)
      ? (runtimeConfig as Record<string, unknown>)
      : {};
  const heartbeat = current.heartbeat;
  return {
    ...current,
    heartbeat: {
      ...(heartbeat !== null &&
      typeof heartbeat === "object" &&
      !Array.isArray(heartbeat)
        ? (heartbeat as Record<string, unknown>)
        : {}),
      wakeOnDemand: true,
    },
  };
}
/**
 * Shown in chat when the agent's heartbeat policy refuses on-demand wakes:
 * messages still post, but nothing starts a run until Wake on demand is on.
 */
export function AgentWakeDisabledNotice({
  agent,
  className,
}: {
  agent: Agent;
  className?: string;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToastActions();
  const [error, setError] = useState<string | null>(null);
  const enable = useMutation({
    mutationFn: () =>
      agentsApi.update(
        agent.id,
        { runtimeConfig: withWakeOnDemand(agent.runtimeConfig) },
        agent.companyId,
      ),
    onSuccess: async () => {
      setError(null);
      pushToast({
        title: `Wake on demand enabled for ${agent.name}`,
        tone: "success",
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.agents.list(agent.companyId),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.agents.detail(agent.id),
        }),
      ]);
    },
    onError: (err) => {
      setError(
        err instanceof Error ? err.message : "Could not update this agent.",
      );
    },
  });

  if (isAgentWakeOnDemandEnabled(agent)) return null;

  return (
    <div data-testid="agent-wake-disabled-notice" className={className}>
      <InlineBanner
        tone="warning"
        icon={BellOff}
        compact
        title={
          <>
            <span className="font-medium">{agent.name}</span> won’t wake on
            demand.
          </>
        }
        actions={
          <>
            <Button size="sm" variant="outline" asChild>
              <Link to={`${agentUrl(agent)}/runtime`}>Runtime settings</Link>
            </Button>
            <Button
              size="sm"
              onClick={() => enable.mutate()}
              disabled={enable.isPending}
            >
              {enable.isPending ? "Turning on…" : "Turn on"}
            </Button>
          </>
        }
      >
        New messages won’t start a run until Wake on demand is on.
        {error ? (
          <p role="alert" className="mt-1 text-destructive">
            {error}
          </p>
        ) : null}
      </InlineBanner>
    </div>
  );
}
