import type { LiveRunForIssue } from "@/api/heartbeats";

export interface AgentActiveRunSummary {
  runId: string;
  liveCount: number;
  status: "running" | "queued";
}

/**
 * One badge per agent: a running turn wins over queued turns behind it, and
 * the count matches the badge's state (running turns for Live, queued turns
 * for Queued).
 */
export function summarizeActiveRunsByAgent(
  runs: readonly Pick<LiveRunForIssue, "id" | "agentId" | "status">[] | undefined,
): Map<string, AgentActiveRunSummary> {
  const byAgent = new Map<string, AgentActiveRunSummary>();
  for (const run of runs ?? []) {
    if (run.status !== "running" && run.status !== "queued") continue;
    const status: AgentActiveRunSummary["status"] = run.status === "running" ? "running" : "queued";
    const existing = byAgent.get(run.agentId);
    if (!existing) {
      byAgent.set(run.agentId, { runId: run.id, liveCount: 1, status });
      continue;
    }
    if (existing.status === status) {
      existing.liveCount += 1;
      continue;
    }
    if (existing.status === "queued" && status === "running") {
      byAgent.set(run.agentId, { runId: run.id, liveCount: 1, status: "running" });
    }
    // A queued turn behind a running one does not inflate the Live count.
  }
  return byAgent;
}
