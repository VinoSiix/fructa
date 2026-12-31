import { AGENT_ROLE_LABELS, type Agent } from "@fructa/shared";
import { Link } from "@/lib/router";
import { agentUrl } from "@/lib/utils";
import { AgentAvatar } from "./AgentAvatar";
import { AgentStatusBadge } from "./StatusBadge";

/** How many crew tiles the dashboard shows before deferring to the roster. */
export const DASHBOARD_CREW_LIMIT = 6;

/**
 * The crew members the dashboard should show when no agent runs are recent:
 * real hired agents, excluding unfinished onboarding setup drafts and
 * terminated agents (the same exclusions the paused-agent banner uses).
 */
export function dashboardCrewRoster(
  agents: readonly Agent[] | undefined,
  limit = DASHBOARD_CREW_LIMIT,
): { visible: Agent[]; hiddenCount: number } {
  const cap = Math.max(0, limit);
  const crew = (agents ?? []).filter(
    (agent) => agent.status !== "terminated" && agent.pauseReason !== "setup",
  );
  const visible = crew.slice(0, cap);
  return { visible, hiddenCount: Math.max(0, crew.length - visible.length) };
}

/**
 * Shown in the dashboard's Agents area instead of a dead "no recent runs" box:
 * the actual crew, with their Fructa faces, roles and current status, plus the
 * way into the roster and Fructa Structure.
 */
export function DashboardCrew({ agents }: { agents: readonly Agent[] }) {
  const { visible, hiddenCount } = dashboardCrewRoster(agents);
  if (visible.length === 0) return null;
  return (
    <div data-testid="dashboard-crew" className="space-y-2">
      <ul className="grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((agent) => {
          const role = AGENT_ROLE_LABELS[agent.role] ?? agent.role;
          const subtitle = agent.title ? `${role} · ${agent.title}` : role;
          return (
            <li key={agent.id} className="min-w-0">
              <Link
                to={agentUrl(agent)}
                className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 no-underline transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <AgentAvatar agent={agent} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{agent.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{subtitle}</span>
                </span>
                <AgentStatusBadge status={agent.status} />
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
        <span>No recent agent runs.</span>
        <span className="flex items-center gap-3">
          {hiddenCount > 0 ? <span>{hiddenCount} more in the roster</span> : null}
          <Link to="/structure" className="font-medium text-foreground hover:underline">
            View structure
          </Link>
          <Link to="/agents/all" className="hover:text-foreground hover:underline">
            All agents
          </Link>
        </span>
      </div>
    </div>
  );
}
