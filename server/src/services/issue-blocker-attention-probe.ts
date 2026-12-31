import { sql } from "drizzle-orm";
import { agentWakeupRequests, heartbeatRuns, issueRelations, issues } from "@fructa/db";

export type BlockedRootProbeRow = {
  id: string;
  has_blocker_edge: boolean;
  has_active_work: boolean;
};

/** Canonical explicit-blocker candidate predicate shared between the probe and BFS. */
export function explicitBlockerCandidateCondition(tableAlias?: "bi") {
  if (tableAlias) {
    return sql`(${sql.raw(tableAlias)}.status <> 'done' or ${sql.raw(tableAlias)}.execution_workspace_id is not null)`;
  }
  return sql`(${issues.status} <> 'done' or ${issues.executionWorkspaceId} is not null)`;
}

/** Canonical open non-hidden child-blocker predicate shared between the probe and BFS. */
export function openChildBlockerCondition(tableAlias?: "child") {
  if (tableAlias) {
    return sql`${sql.raw(tableAlias)}.hidden_at is null and ${sql.raw(tableAlias)}.status not in ('done', 'cancelled')`;
  }
  return sql`${issues.hiddenAt} is null and ${issues.status} not in ('done', 'cancelled')`;
}

/** Canonical live heartbeat-run status predicate shared between the probe and evidence queries. */
export function activeBlockerRunStatusCondition() {
  return sql`${heartbeatRuns.status} in ('queued', 'running')`;
}

/** Canonical active wake status predicate shared between the probe and evidence queries. */
export function blockerAttentionActiveWakeStatusCondition() {
  return sql`${agentWakeupRequests.status} in ('queued', 'deferred_issue_execution')`;
}

/** Canonical live-work condition shared between the edge probe and the slim active-work probe. */
function blockedRootActiveWorkCondition(companyId: string, rootAlias: "p" | "b") {
  return sql`(
    (
      ${sql.raw(rootAlias)}.execution_run_id is not null
      and exists (
        select 1
        from ${heartbeatRuns}
        where ${heartbeatRuns.companyId} = ${companyId}
          and ${heartbeatRuns.id} = ${sql.raw(rootAlias)}.execution_run_id
          and ${activeBlockerRunStatusCondition()}
      )
    )
    or exists (
      select 1
      from ${agentWakeupRequests}
      left join ${heartbeatRuns}
        on ${heartbeatRuns.id} = ${agentWakeupRequests.runId}
        and ${heartbeatRuns.companyId} = ${companyId}
      where ${agentWakeupRequests.companyId} = ${companyId}
        and ${blockerAttentionActiveWakeStatusCondition()}
        and (${agentWakeupRequests.runId} is null or ${activeBlockerRunStatusCondition()})
        and (${agentWakeupRequests.payload} ->> 'issueId') = ${sql.raw(rootAlias)}.id::text
    )
  )`;
}

/**
 * Single-query pre-probe for blocked roots when `listBlockerAttention` is
 * called without preloaded company-wide run/wake facts. Evaluates the
 * company-level edge gate and the per-root probe in one round trip: when the
 * company has no `blocks` issue relation and no open non-hidden child task
 * anywhere, the gate's CASE arm skips the per-root edge EXISTS clauses at
 * runtime and every root is answered from live-work evidence only.
 * Over-inclusive by design: any relation or child anywhere in the company
 * keeps the full per-root edge probe.
 *
 * Identifies which blocked roots actually have an unresolved explicit `blocks`
 * relation (or a `done` blocker with an execution workspace that may still be
 * pending finalize) or an open non-hidden child task. Roots with no edges only
 * depend on whether the root itself has a live run or active wake, avoiding
 * extra BFS and evidence round-trips.
 */
export async function probeBlockedRoots(
  dbOrTx: { execute: <T>(query: ReturnType<typeof sql>) => Promise<T[]> },
  companyId: string,
  roots: ReadonlyArray<{ id: string; executionRunId?: string | null }>,
): Promise<Map<string, BlockedRootProbeRow>> {
  if (roots.length === 0) return new Map();
  // A VALUES list with one row per root keeps the planner's row estimate exact
  // (an unnest() parameter array falls back to a 10-row generic estimate, which
  // makes PostgreSQL keep re-planning this prepared statement on every call).
  const rootValues = sql.join(
    roots.map((root) => sql`(${root.id}::uuid, ${root.executionRunId ?? ""}::text)`),
    sql`, `,
  );
  const rows = await dbOrTx.execute<BlockedRootProbeRow>(sql`
    with company_edges as materialized (
      select (
        exists (
          select 1
          from ${issueRelations}
          where ${issueRelations.companyId} = ${companyId}
            and ${issueRelations.type} = 'blocks'
        )
        or exists (
          select 1
          from ${issues}
          where ${issues.companyId} = ${companyId}
            and ${issues.parentId} is not null
            and ${openChildBlockerCondition()}
        )
      ) as has_potential_blocker_edges
    ), blocked_roots as (
      select
        root.id,
        nullif(root.execution_run_id, '')::uuid as execution_run_id
      from (values ${rootValues}) as root(id, execution_run_id)
    ), probed as (
      select
        b.id,
        b.execution_run_id,
        case
          when (select has_potential_blocker_edges from company_edges) then (
            exists (
              select 1
              from ${issueRelations}
              inner join ${issues} as bi on bi.id = ${issueRelations.issueId}
              where ${issueRelations.companyId} = ${companyId}
                and ${issueRelations.type} = 'blocks'
                and ${issueRelations.relatedIssueId} = b.id
                and bi.company_id = ${companyId}
                and ${explicitBlockerCandidateCondition("bi")}
            )
            or exists (
              select 1
              from ${issues} as child
              where child.company_id = ${companyId}
                and child.parent_id = b.id
                and ${openChildBlockerCondition("child")}
            )
          )
          else false
        end as has_blocker_edge
      from blocked_roots b
    )
    select
      p.id,
      p.has_blocker_edge,
      case
        when p.has_blocker_edge then false
        else ${blockedRootActiveWorkCondition(companyId, "p")}
      end as has_active_work
    from probed p
  `);
  return new Map(rows.map((row) => [row.id, row]));
}
