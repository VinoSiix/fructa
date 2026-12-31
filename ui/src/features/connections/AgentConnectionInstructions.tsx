import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  connectionInstructionContext,
  connectionInstructionsConfig,
} from "@fructa/shared/connection-instructions";
import type { AppDefinition } from "@fructa/shared";
import { toolsApi } from "@/api/tools";
import { queryKeys } from "@/lib/queryKeys";
import { Link } from "@/lib/router";
import { QueryErrorState, useQueryView } from "@/components/QueryView";
import { InlineBanner } from "@/components/InlineBanner";
import { ANALYTICS_MASK_CLASS } from "@/lib/analytics/privacy";
import { cn } from "@/lib/utils";

type GetConnectableAppDefinition = (slug: string) => AppDefinition | null;

/** The catalog is ~1 MB; load it only for agents that actually have instruction-enabled connections. */
let getAppDefinitionPromise: Promise<GetConnectableAppDefinition> | null = null;
function loadGetConnectableAppDefinition(): Promise<GetConnectableAppDefinition> {
  getAppDefinitionPromise ??= import("@fructa/shared/app-definitions").then((module) => module.getConnectableAppDefinition);
  return getAppDefinitionPromise;
}

export function AgentConnectionInstructions({ companyId, agentId }: { companyId: string; agentId: string }) {
  const query = useQuery({
    queryKey: [...queryKeys.tools.effectiveProfilesForAgent(companyId, agentId), "connections"],
    queryFn: () => toolsApi.getEffectiveProfileConnectionsForAgent(companyId, agentId),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const view = useQueryView(query);
  const sources = query.data?.installedConnections.filter((connection) => connection.agentInstructions && connection.enabled && connection.status === "active") ?? [];
  const needsCatalog = sources.length > 0;
  const [getAppDefinition, setGetAppDefinition] = useState<GetConnectableAppDefinition | null>(null);
  useEffect(() => {
    if (!needsCatalog) return;
    let active = true;
    loadGetConnectableAppDefinition().then((loaded) => {
      if (active) setGetAppDefinition(() => loaded);
    });
    return () => {
      active = false;
    };
  }, [needsCatalog]);
  if (query.isLoading || view.kind === "reconnecting") return <p className="text-sm text-muted-foreground">Loading connection instructions…</p>;
  if (view.kind === "error") return <QueryErrorState error={query.error} action="load connection instructions" onRetry={view.retry} retrying={view.isFetching} />;
  if (!sources.length) return null;
  if (!getAppDefinition) return <p className="text-sm text-muted-foreground">Loading connection instructions…</p>;
  return <section className="mt-8 space-y-4" aria-label="From connections">
    <h3 className="text-sm font-medium">From connections</h3>
    <p className="text-sm text-muted-foreground">Enabled instructions are included when the connection is available for the task. Access can depend on the task’s responsible person and action permissions.</p>
    {sources.map((connection) => {
      const config = connectionInstructionsConfig(connection);
      const app = getAppDefinition(String(config.sourceTemplateKey ?? ""));
      const context = connectionInstructionContext(app, config);
      return <div key={connection.id} className="space-y-3 rounded-lg border border-border p-4">
        <Link className={cn("text-sm font-medium underline underline-offset-2", ANALYTICS_MASK_CLASS)} to={`/apps/${connection.id}/permissions`}>{connection.name}</Link>
        {!connection.agentInstructions!.enabled && <InlineBanner tone="warning">These instructions are turned off for this connection.</InlineBanner>}
        {context === null ? <InlineBanner tone="warning">Complete this connection’s configuration before agents receive its instructions.</InlineBanner>
          : <p className={cn("whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground", ANALYTICS_MASK_CLASS)}>{connection.agentInstructions!.text}</p>}
      </div>;
    })}
  </section>;
}
