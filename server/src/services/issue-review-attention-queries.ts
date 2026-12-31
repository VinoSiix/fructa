import { and, eq, sql, type SQL } from "drizzle-orm";
import {
  agentWakeupRequests,
  agents,
  approvals,
  authUsers,
  chatConversations,
  chatEndpoints,
  heartbeatRuns,
  issueApprovals,
  issueRecoveryActions,
  issueThreadInteractions,
  issues,
  toolActionDeliveries,
  toolActionRequests,
  type Db,
} from "@fructa/db";
import { visibleIssueCondition } from "./issue-visibility.js";
import { nonIdleSlackIssueCondition } from "./slack-conversation-state.js";
import { activeWakeupRequestStatusCondition } from "./successful-run-handoff-state.js";

export type ReviewAttentionDb = Pick<Db, "select" | "selectDistinct">;

export type ReviewAttentionAgentRow = {
  id: string;
  companyId: string;
  name: string;
  role: string;
  title?: string | null;
  status: string;
  reportsTo: string | null;
};

export type SelectedReviewIssue = {
  id: string;
  companyId: string;
  identifier: string | null;
  title: string;
  status: string;
  projectId?: string | null;
  goalId?: string | null;
  parentId?: string | null;
  assigneeAgentId: string | null;
  assigneeUserId: string | null;
  createdByAgentId: string | null;
  createdByUserId?: string | null;
  conversationAgentId: string | null;
  conversationUserId: string | null;
  conversationState: "active" | "waiting" | null;
  executionRunId?: string | null;
  executionPolicy: Record<string, unknown> | null;
  executionState: Record<string, unknown> | null;
  monitorNextCheckAt: Date | null;
  monitorAttemptCount: number | null;
  lastStatusDecisionId: string | null;
  updatedAt: Date;
};

export type ReviewAttentionFactRow = {
  id: string;
  companyId: string;
  issueId: string;
  status: string;
  createdAt: Date;
};

export type ActiveRunFact = {
  id: string;
  companyId: string;
  issueId: string | null;
  recoveryActionId?: string | null;
  agentId: string;
  status: string;
  createdAt: Date;
};

export type ActiveWakeFact = {
  id: string;
  companyId: string;
  issueId: string | null;
  payloadIssueId?: string | null;
  recoveryActionId?: string | null;
  agentId: string;
  status: string;
  reason: string | null;
  idempotencyKey: string | null;
  runId: string | null;
  createdAt: Date;
};

export type ToolDeliveryCandidateFact = {
  id: string;
  companyId: string;
  issueId: string;
  requestIssueId?: string | null;
  agentId: string | null;
  createdAt: Date;
};

export type RunLinkedToolWakeFact = {
  id: string;
  runId: string | null;
  idempotencyKey: string | null;
  issueId?: string | null;
};

export type InteractionFact = {
  id: string;
  companyId: string;
  issueId: string;
  status: string;
  kind: string;
  continuationPolicy?: string;
  createdByAgentId: string | null;
  sourceRunId: string | null;
  addresseeAgentId: string | null;
  effectiveResolverPolicy: string;
  resolverPolicyProvenance: string;
  createdAt: Date;
};

export type ActiveChatEndpointFact = {
  id: string;
  assignedAgentId: string;
};

export type RecoveryIssueFact = {
  id: string;
  companyId: string;
  originKind: string | null;
  originId: string | null;
  status: string;
  createdAt: Date;
};

export type UserNameFact = {
  id: string;
  name: string | null;
};

type RawWithDate<T extends { createdAt: Date }> = Omit<T, "createdAt"> & {
  createdAt: string | Date;
};

type RawSelectedReviewIssue = Omit<SelectedReviewIssue, "monitorNextCheckAt" | "updatedAt"> & {
  monitorNextCheckAt: string | Date | null;
  updatedAt: string | Date;
};

export const reviewAttentionIssueSelect = {
  id: issues.id,
  companyId: issues.companyId,
  identifier: issues.identifier,
  title: issues.title,
  status: issues.status,
  projectId: issues.projectId,
  goalId: issues.goalId,
  parentId: issues.parentId,
  assigneeAgentId: issues.assigneeAgentId,
  assigneeUserId: issues.assigneeUserId,
  createdByAgentId: issues.createdByAgentId,
  createdByUserId: issues.createdByUserId,
  conversationAgentId: issues.conversationAgentId,
  conversationUserId: issues.conversationUserId,
  conversationState: issues.conversationState,
  executionRunId: issues.executionRunId,
  executionPolicy: issues.executionPolicy,
  executionState: issues.executionState,
  monitorNextCheckAt: issues.monitorNextCheckAt,
  monitorAttemptCount: issues.monitorAttemptCount,
  lastStatusDecisionId: issues.lastStatusDecisionId,
  updatedAt: issues.updatedAt,
};

export function parseObject(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

function meetsSlackWaitingScalarPreconditions(issue: SelectedReviewIssue): boolean {
  if (issue.status !== "in_review") return false;
  if (!issue.assigneeAgentId) return false;
  if (issue.executionRunId !== null && issue.executionRunId !== undefined) return false;
  if (issue.monitorNextCheckAt !== null) return false;
  const executionState = parseObject(issue.executionState);
  const stateStatus = typeof executionState.status === "string" ? executionState.status : "";
  if (stateStatus === "pending" || stateStatus === "changes_requested") return false;
  const monitor = parseObject(executionState.monitor);
  const monitorStatus = typeof monitor.status === "string" ? monitor.status : "";
  if (monitorStatus === "scheduled" || monitorStatus === "triggered") return false;
  return true;
}

export async function excludeIdleSlackReviewIssues(
  dbOrTx: ReviewAttentionDb,
  companyId: string,
  unknownSlackRows: SelectedReviewIssue[],
): Promise<Set<string>> {
  const candidateIds = unknownSlackRows
    .filter(meetsSlackWaitingScalarPreconditions)
    .map((row) => row.id);
  if (candidateIds.length === 0) return new Set();

  const idleRows = await dbOrTx
    .select({ id: sql<string>`idle."id"` })
    .from(sql`(
      with _waiting_slack_issues as materialized (
        select distinct ${chatConversations.issueId} as "issueId"
        from ${chatConversations}
        inner join ${chatEndpoints}
          on ${chatEndpoints.id} = ${chatConversations.endpointId}
          and ${chatEndpoints.companyId} = ${chatConversations.companyId}
        where ${chatConversations.companyId} = ${companyId}
          and ${chatConversations.issueId} is not null
          and ${chatConversations.issueId} = any(${sql.param(candidateIds)}::uuid[])
          and ${chatConversations.state} = 'waiting'
          and ${chatEndpoints.provider} IN ('slack', 'speko')
          and ${chatEndpoints.status} IN ('active', 'verifying')
      )
      select ${issues.id} as "id"
      from _waiting_slack_issues w
      inner join ${issues}
        on ${issues.id} = w."issueId"
        and ${issues.companyId} = ${companyId}
      where exists (select 1 from _waiting_slack_issues)
        and not (${nonIdleSlackIssueCondition()})
    ) as idle`);
  return new Set(idleRows.map((row) => row.id));
}

export function queryToolActionDeliveryCandidates(
  dbOrTx: ReviewAttentionDb,
  companyId: string,
  extraWhere: SQL | undefined,
) {
  return dbOrTx
    .select({
      id: toolActionDeliveries.actionRequestId,
      companyId: toolActionDeliveries.companyId,
      issueId: toolActionDeliveries.issueId,
      agentId: toolActionRequests.requestedByAgentId,
      createdAt: toolActionDeliveries.createdAt,
    })
    .from(toolActionDeliveries)
    .innerJoin(
      toolActionRequests,
      and(
        eq(toolActionRequests.id, toolActionDeliveries.actionRequestId),
        eq(toolActionRequests.companyId, companyId),
      ),
    )
    .innerJoin(
      issueThreadInteractions,
      and(
        eq(issueThreadInteractions.id, toolActionDeliveries.interactionId),
        eq(issueThreadInteractions.companyId, companyId),
      ),
    )
    .innerJoin(
      issues,
      and(
        eq(issues.id, toolActionDeliveries.issueId),
        eq(issues.companyId, companyId),
        eq(issues.assigneeAgentId, toolActionRequests.requestedByAgentId),
      ),
    )
    .innerJoin(
      agents,
      and(
        eq(agents.id, toolActionRequests.requestedByAgentId),
        eq(agents.companyId, companyId),
      ),
    )
    .where(and(eq(toolActionDeliveries.companyId, companyId), extraWhere));
}

export function parseJsonArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (typeof value === "string") {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  }
  return [];
}

export function parseJsonDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

export function parseNullableJsonDate(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  return value instanceof Date ? value : new Date(value);
}

function activeRecoveryIssuesSelect(
  companyId: string,
  originKind: "harness_liveness_escalation" | "stranded_issue_recovery",
  originIds?: string[],
): SQL {
  const originFilter = originIds
    ? sql`and ${issues.originId} = any(${sql.param(originIds)}::text[])`
    : sql``;
  return sql`
    select
      ${issues.id} as "id",
      ${issues.companyId} as "companyId",
      ${issues.originKind} as "originKind",
      ${issues.originId} as "originId",
      ${issues.status} as "status",
      ${issues.createdAt} as "createdAt"
    from ${issues}
    where ${issues.companyId} = ${companyId}
      and ${issues.originKind} = ${sql.raw(`'${originKind}'`)}
      and ${issues.originId} is not null
      ${originFilter}
      and ${visibleIssueCondition()}
      and ${issues.status} NOT IN ('done', 'cancelled')
  `;
}

export async function loadCombinedRecoveryIssues(
  dbOrTx: ReviewAttentionDb,
  companyId: string,
  activeReviewIds: string[],
): Promise<RecoveryIssueFact[]> {
  const [combined] = await dbOrTx
    .select({
      rows: sql<unknown>`(
        select coalesce(json_agg(t), '[]'::json)
        from (
          (${activeRecoveryIssuesSelect(companyId, "stranded_issue_recovery", activeReviewIds)})
          union all
          (${activeRecoveryIssuesSelect(companyId, "harness_liveness_escalation")})
        ) t
      )`,
    })
    .from(sql`(select 1) as _review_attention_recovery`);

  return parseJsonArray<RawWithDate<RecoveryIssueFact>>(combined?.rows).map((row) => ({
    ...row,
    createdAt: parseJsonDate(row.createdAt),
  }));
}

const TOOL_ACTION_RESPONSE_UUID_REGEX =
  "^tool-action-response:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$";
const CANONICAL_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toolActionRequestIdFromKeyExpr(idempotencyKeyExpr: SQL): SQL {
  return sql`case
    when ${idempotencyKeyExpr} ~ ${sql.raw(`'${TOOL_ACTION_RESPONSE_UUID_REGEX}'`)}
    then substring(${idempotencyKeyExpr} from 22)::uuid
  end`;
}

// Prefer indexed run-binding columns (`native_issue_id`, `issue_id`) in the same
// precedence order as `boundRunIssueId`, while preserving exact SQL
// `coalesce(context_snapshot->>'issueId', context_snapshot->>'taskId')` semantics
// (an explicit empty string `issueId: ""` does not fall through to `taskId`).
const activeRunIssueIdExpr = sql`coalesce(
  ${heartbeatRuns.nativeIssueId}::text,
  ${heartbeatRuns.issueId}::text,
  ${heartbeatRuns.contextSnapshot} ->> 'issueId',
  ${heartbeatRuns.contextSnapshot} ->> 'taskId'
)`;

type SharedAttentionLivenessSourceProbe = {
  toolActionRequests: boolean;
  liveRuns: boolean;
  recoveryIssues: boolean;
};

// One indexed round trip decides which heavy shared-liveness CTEs/JSON
// subplans are provably empty for this company: tool-action facts (inner-join
// tool_action_requests), live-run facts (heartbeat_runs queued/running), and
// recovery issues (issues origin_kind). Every probe is a pure over-approximate
// existence check over the exact company-scoped table the omitted SQL reads.
async function probeSharedAttentionLivenessSources(
  dbOrTx: ReviewAttentionDb,
  companyId: string,
  options: { probeToolActions: boolean; probeStrandedRecoveryIssues: boolean },
): Promise<SharedAttentionLivenessSourceProbe> {
  const toolActionProbe = options.probeToolActions
    ? sql`exists (select 1 from ${toolActionRequests} where ${toolActionRequests.companyId} = ${companyId})`
    : sql`false`;
  const recoveryOriginKinds = options.probeStrandedRecoveryIssues
    ? sql`in ('harness_liveness_escalation', 'stranded_issue_recovery')`
    : sql`in ('harness_liveness_escalation')`;
  const [row] = await dbOrTx
    .select({
      toolActionRequests: sql<boolean>`${toolActionProbe}`,
      liveRuns: sql<boolean>`exists (select 1 from ${heartbeatRuns} where ${heartbeatRuns.companyId} = ${companyId} and ${heartbeatRuns.status} IN ('queued', 'running'))`,
      recoveryIssues: sql<boolean>`exists (select 1 from ${issues} where ${issues.companyId} = ${companyId} and ${issues.originKind} ${recoveryOriginKinds})`,
    })
    .from(sql`(select 1) as _shared_liveness_probe`);
  return {
    toolActionRequests: row?.toolActionRequests === true,
    liveRuns: row?.liveRuns === true,
    recoveryIssues: row?.recoveryIssues === true,
  };
}

export async function loadSharedAttentionLivenessFacts(
  dbOrTx: ReviewAttentionDb,
  companyId: string,
  options: {
    loadActiveChatEndpoints: boolean;
    loadReviewFacts?: boolean;
  },
) {
  const emptyJson = sql<unknown>`'[]'::json`;
  const loadReviewFacts = options.loadReviewFacts !== false;
  // Probe once so the shared bundle can omit CTE/JSON subplans that are
  // provably empty for this company (tool-action facts, live runs, recovery
  // issues), cutting its SQL text and PostgreSQL planning cost.
  const sourceProbe = await probeSharedAttentionLivenessSources(dbOrTx, companyId, {
    probeToolActions: loadReviewFacts,
    probeStrandedRecoveryIssues: loadReviewFacts,
  });
  const loadToolActionFacts = loadReviewFacts && sourceProbe.toolActionRequests;
  const loadLiveRuns = sourceProbe.liveRuns;
  const loadRecoveryIssues = sourceProbe.recoveryIssues;
  const activeChatEndpointsExpr = options.loadActiveChatEndpoints
    ? sql`(
        select coalesce(json_agg(t), '[]'::json)
        from (
          select
            ${chatEndpoints.id} as "id",
            ${chatEndpoints.assignedAgentId} as "assignedAgentId"
          from ${chatEndpoints}
          where ${chatEndpoints.companyId} = ${companyId}
            and ${chatEndpoints.status} = 'active'
        ) t
      )`
    : emptyJson;

  const sharedRecoveryIssuesExpr = !loadRecoveryIssues
    ? emptyJson
    : loadReviewFacts
      ? sql`(
          select coalesce(json_agg(t), '[]'::json)
          from (
            (${activeRecoveryIssuesSelect(companyId, "harness_liveness_escalation")})
            union all
            (${activeRecoveryIssuesSelect(companyId, "stranded_issue_recovery")})
          ) t
        )`
      : sql`(
          select coalesce(json_agg(t), '[]'::json)
          from (${activeRecoveryIssuesSelect(companyId, "harness_liveness_escalation")}) t
        )`;

  // Live-run CTEs are only planned when `heartbeat_runs` has a queued/running
  // row for this company. Tool-action wake facts join `_shared_live_runs`, so
  // keep a typed empty definition for them when tool actions exist without
  // live runs.
  const liveRunsCtes = loadLiveRuns
    ? sql`_shared_live_recovery_runs as materialized (
        select
          ${heartbeatRuns.id} as "id",
          ${heartbeatRuns.contextSnapshot} ->> 'recoveryActionId' as "recoveryActionId"
        from ${heartbeatRuns}
        where ${heartbeatRuns.companyId} = ${companyId}
          and ${heartbeatRuns.status} IN ('queued', 'running')
          and (${heartbeatRuns.contextSnapshot} ->> 'recoveryActionId') IS NOT NULL
          and exists (
            select 1
            from issue_recovery_actions
            where issue_recovery_actions.company_id = ${companyId}
              and issue_recovery_actions.status IN ('active', 'escalated')
              and issue_recovery_actions.owner_agent_id is not null
              and issue_recovery_actions.owner_user_id is null
              and not (issue_recovery_actions.status = 'escalated' and issue_recovery_actions.owner_type = 'board')
          )
      ),
      _shared_live_runs as materialized (
        select
          ${heartbeatRuns.id} as "id",
          ${heartbeatRuns.companyId} as "companyId",
          ${activeRunIssueIdExpr} as "issueId",
          rec."recoveryActionId" as "recoveryActionId",
          ${heartbeatRuns.agentId} as "agentId",
          ${heartbeatRuns.status} as "status",
          ${heartbeatRuns.createdAt} as "createdAt"
        from ${heartbeatRuns}
        left join _shared_live_recovery_runs rec
          on rec."id" = ${heartbeatRuns.id}
        where ${heartbeatRuns.companyId} = ${companyId}
          and ${heartbeatRuns.status} IN ('queued', 'running')
      ),
      `
    : loadToolActionFacts
      ? sql`_shared_live_runs as materialized (
        select null::uuid as "id" where false
      ),
      `
      : sql``;

  const activeRunsExpr = loadLiveRuns
    ? sql`(
        select coalesce(json_agg(t), '[]'::json)
        from _shared_live_runs t
      )`
    : emptyJson;

  const runLinkedToolWakesCte = loadToolActionFacts
    ? sql`,
      _shared_run_linked_tool_wakes as materialized (
        select
          w."id",
          w."runId",
          w."idempotencyKey",
          w."toolActionRequestId",
          tool_action_requests.issue_id as "issueId"
        from (
          select
            agent_wakeup_requests.id as "id",
            agent_wakeup_requests.run_id as "runId",
            agent_wakeup_requests.idempotency_key as "idempotencyKey",
            ${toolActionRequestIdFromKeyExpr(sql`agent_wakeup_requests.idempotency_key`)} as "toolActionRequestId"
          from _shared_live_runs r
          inner join agent_wakeup_requests
            on agent_wakeup_requests.company_id = ${companyId}
            and agent_wakeup_requests.run_id is not null
            and agent_wakeup_requests.run_id = r."id"
            and agent_wakeup_requests.idempotency_key LIKE 'tool-action-response:%'
            and agent_wakeup_requests.status NOT IN ('skipped', 'failed', 'cancelled')
          where exists (select 1 from _shared_live_runs)
        ) w
        inner join tool_action_requests
          on tool_action_requests.id = w."toolActionRequestId"
          and tool_action_requests.company_id = ${companyId}
        where exists (select 1 from _shared_live_runs)
          and w."toolActionRequestId" is not null
      ),
      _shared_undelivered_tool_deliveries as materialized (
        select
          tool_action_deliveries.action_request_id as "actionRequestId",
          tool_action_deliveries.company_id as "companyId",
          tool_action_deliveries.issue_id as "issueId",
          tool_action_deliveries.interaction_id as "interactionId",
          tool_action_deliveries.created_at as "createdAt"
        from tool_action_deliveries
        where tool_action_deliveries.company_id = ${companyId}
          and tool_action_deliveries.delivered_at is null
      ),
      _shared_delivered_tool_request_ids as materialized (
        select w."toolActionRequestId" as "actionRequestId"
        from _shared_run_linked_tool_wakes w
        union
        select ${toolActionRequestIdFromKeyExpr(sql`aw."idempotencyKey"`)} as "actionRequestId"
        from _shared_active_wakes aw
        where aw."idempotencyKey" LIKE 'tool-action-response:%'
          and ${toolActionRequestIdFromKeyExpr(sql`aw."idempotencyKey"`)} is not null
      )`
    : sql``;

  const undeliveredToolDeliveriesExpr = loadToolActionFacts
    ? sql`(
        select coalesce(json_agg(t), '[]'::json)
        from (
          select
            d."actionRequestId" as "id",
            d."companyId" as "companyId",
            d."issueId" as "issueId",
            tool_action_requests.issue_id as "requestIssueId",
            tool_action_requests.requested_by_agent_id as "agentId",
            d."createdAt" as "createdAt"
          from _shared_undelivered_tool_deliveries d
          inner join tool_action_requests
            on tool_action_requests.id = d."actionRequestId"
            and tool_action_requests.company_id = ${companyId}
          inner join issue_thread_interactions
            on issue_thread_interactions.id = d."interactionId"
            and issue_thread_interactions.company_id = ${companyId}
          inner join issues
            on issues.id = d."issueId"
            and issues.company_id = ${companyId}
            and issues.status = 'in_review'
            and issues.assignee_agent_id = tool_action_requests.requested_by_agent_id
          inner join agents
            on agents.id = tool_action_requests.requested_by_agent_id
            and agents.company_id = ${companyId}
          where exists (select 1 from _shared_undelivered_tool_deliveries)
            and issue_thread_interactions.status <> 'pending'
            and agents.status NOT IN ('paused', 'terminated', 'pending_approval')
        ) t
      )`
    : emptyJson;

  const runLinkedToolWakesExpr = loadToolActionFacts
    ? sql`(
        select coalesce(json_agg(t), '[]'::json)
        from (
          select "id", "runId", "idempotencyKey", "issueId"
          from _shared_run_linked_tool_wakes
        ) t
      )`
    : emptyJson;

  const deliveredToolContinuationCandidatesExpr = loadToolActionFacts
    ? sql`(
        select coalesce(json_agg(t), '[]'::json)
        from (
          select
            tool_action_deliveries.action_request_id as "id",
            tool_action_deliveries.company_id as "companyId",
            tool_action_deliveries.issue_id as "issueId",
            tool_action_requests.issue_id as "requestIssueId",
            tool_action_requests.requested_by_agent_id as "agentId",
            tool_action_deliveries.created_at as "createdAt"
          from _shared_delivered_tool_request_ids req
          inner join tool_action_deliveries
            on tool_action_deliveries.action_request_id = req."actionRequestId"
            and tool_action_deliveries.company_id = ${companyId}
            and tool_action_deliveries.delivered_at is not null
          inner join tool_action_requests
            on tool_action_requests.id = tool_action_deliveries.action_request_id
            and tool_action_requests.company_id = ${companyId}
          inner join issue_thread_interactions
            on issue_thread_interactions.id = tool_action_deliveries.interaction_id
            and issue_thread_interactions.company_id = ${companyId}
          inner join issues
            on issues.id = tool_action_deliveries.issue_id
            and issues.company_id = ${companyId}
            and issues.status = 'in_review'
            and issues.assignee_agent_id = tool_action_requests.requested_by_agent_id
          inner join agents
            on agents.id = tool_action_requests.requested_by_agent_id
            and agents.company_id = ${companyId}
          where exists (select 1 from _shared_delivered_tool_request_ids)
        ) t
      )`
    : emptyJson;

  const [bundle] = await dbOrTx
    .select({
      activeRuns: sql<unknown>`_shared."activeRuns"`,
      activeWakes: sql<unknown>`_shared."activeWakes"`,
      recoveryIssues: sql<unknown>`_shared."recoveryIssues"`,
      undeliveredToolDeliveries: sql<unknown>`_shared."undeliveredToolDeliveries"`,
      runLinkedToolWakes: sql<unknown>`_shared."runLinkedToolWakes"`,
      deliveredToolContinuationCandidates: sql<unknown>`_shared."deliveredToolContinuationCandidates"`,
      activeChatEndpoints: sql<unknown>`_shared."activeChatEndpoints"`,
    })
    .from(sql`(
      with ${liveRunsCtes}_shared_active_wakes as materialized (
        select
          ${agentWakeupRequests.id} as "id",
          ${agentWakeupRequests.companyId} as "companyId",
          coalesce(
            wake_payload."issueId",
            wake_payload."taskId",
            wake_payload."_fructaWakeContext" ->> 'issueId',
            wake_payload."_fructaWakeContext" ->> 'taskId'
          ) as "issueId",
          wake_payload."issueId" as "payloadIssueId",
          wake_payload."recoveryActionId" as "recoveryActionId",
          ${agentWakeupRequests.agentId} as "agentId",
          ${agentWakeupRequests.status} as "status",
          ${agentWakeupRequests.reason} as "reason",
          ${agentWakeupRequests.idempotencyKey} as "idempotencyKey",
          ${agentWakeupRequests.runId} as "runId",
          ${agentWakeupRequests.requestedAt} as "createdAt"
        from ${agentWakeupRequests}
        left join lateral jsonb_to_record(
          jsonb_path_query_first(${agentWakeupRequests.payload}, 'strict $ ? (@.type() == "object")')
        ) as wake_payload(
          "issueId" text,
          "taskId" text,
          "recoveryActionId" text,
          "_fructaWakeContext" jsonb
        ) on true
        where ${agentWakeupRequests.companyId} = ${companyId}
          and ${activeWakeupRequestStatusCondition()}
      )${runLinkedToolWakesCte}
      select
        ${activeRunsExpr} as "activeRuns",
        (
          select coalesce(json_agg(t), '[]'::json)
          from _shared_active_wakes t
        ) as "activeWakes",
        ${sharedRecoveryIssuesExpr} as "recoveryIssues",
        ${undeliveredToolDeliveriesExpr} as "undeliveredToolDeliveries",
        ${runLinkedToolWakesExpr} as "runLinkedToolWakes",
        ${deliveredToolContinuationCandidatesExpr} as "deliveredToolContinuationCandidates",
        ${activeChatEndpointsExpr} as "activeChatEndpoints"
    ) as _shared`);

  const recoveryIssues = parseJsonArray<RawWithDate<RecoveryIssueFact>>(bundle?.recoveryIssues).map((row) => ({
    ...row,
    createdAt: parseJsonDate(row.createdAt),
  }));
  const livenessEscalationIssues: RecoveryIssueFact[] = [];
  const strandedRecoveryIssues: RecoveryIssueFact[] = [];
  for (const row of recoveryIssues) {
    if (row.originKind === "harness_liveness_escalation") {
      livenessEscalationIssues.push(row);
    } else if (row.originKind === "stranded_issue_recovery") {
      strandedRecoveryIssues.push(row);
    }
  }

  return {
    activeRuns: parseJsonArray<RawWithDate<ActiveRunFact>>(bundle?.activeRuns).map((row) => ({
      ...row,
      createdAt: parseJsonDate(row.createdAt),
    })),
    activeWakes: parseJsonArray<RawWithDate<ActiveWakeFact>>(bundle?.activeWakes).map((row) => ({
      ...row,
      createdAt: parseJsonDate(row.createdAt),
    })),
    livenessEscalationIssues,
    strandedRecoveryIssues: loadReviewFacts ? strandedRecoveryIssues : undefined,
    undeliveredToolDeliveries: loadReviewFacts
      ? parseJsonArray<RawWithDate<ToolDeliveryCandidateFact>>(bundle?.undeliveredToolDeliveries).map((row) => ({
          ...row,
          createdAt: parseJsonDate(row.createdAt),
        }))
      : undefined,
    runLinkedToolWakes: loadReviewFacts
      ? parseJsonArray<RunLinkedToolWakeFact>(bundle?.runLinkedToolWakes)
      : undefined,
    deliveredToolContinuationCandidates: loadReviewFacts
      ? parseJsonArray<RawWithDate<ToolDeliveryCandidateFact>>(bundle?.deliveredToolContinuationCandidates).map(
          (row) => ({
            ...row,
            createdAt: parseJsonDate(row.createdAt),
          }),
        )
      : undefined,
    activeChatEndpoints: options.loadActiveChatEndpoints
      ? parseJsonArray<ActiveChatEndpointFact>(bundle?.activeChatEndpoints)
      : undefined,
  };
}

type ReviewAttentionBaseLoad = {
  loadIssues: boolean;
  loadAgents: boolean;
  loadUsers: boolean;
  knownUserIds?: string[];
};

function reviewIssuesMaterializedCte(
  companyId: string,
  uuidTargetReviewIds: string[],
): SQL {
  return sql`_review_issues as materialized (
          select
            ${issues.id} as "id",
            ${issues.companyId} as "companyId",
            ${issues.identifier} as "identifier",
            ${issues.title} as "title",
            ${issues.status} as "status",
            ${issues.projectId} as "projectId",
            ${issues.goalId} as "goalId",
            ${issues.parentId} as "parentId",
            ${issues.assigneeAgentId} as "assigneeAgentId",
            ${issues.assigneeUserId} as "assigneeUserId",
            ${issues.createdByAgentId} as "createdByAgentId",
            ${issues.createdByUserId} as "createdByUserId",
            ${issues.conversationAgentId} as "conversationAgentId",
            ${issues.conversationUserId} as "conversationUserId",
            ${issues.conversationState} as "conversationState",
            ${issues.executionRunId} as "executionRunId",
            ${issues.executionPolicy} as "executionPolicy",
            ${issues.executionState} as "executionState",
            ${issues.monitorNextCheckAt} as "monitorNextCheckAt",
            ${issues.monitorAttemptCount} as "monitorAttemptCount",
            ${issues.lastStatusDecisionId} as "lastStatusDecisionId",
            ${issues.updatedAt} as "updatedAt"
          from ${issues}
          where ${issues.companyId} = ${companyId}
            and ${issues.id} = any(${sql.param(uuidTargetReviewIds)}::uuid[])
        )`;
}

function reviewIssuesJsonExpr(loadIssues: boolean): SQL {
  return loadIssues
    ? sql`(select coalesce(json_agg(t), '[]'::json) from _review_issues t)`
    : sql`'[]'::json`;
}

function reviewAttentionAgentsJsonExpr(loadAgents: boolean, companyId: string): SQL {
  return loadAgents
    ? sql`(
        select coalesce(json_agg(t), '[]'::json)
        from (
          select
            ${agents.id} as "id",
            ${agents.companyId} as "companyId",
            ${agents.name} as "name",
            ${agents.role} as "role",
            ${agents.title} as "title",
            ${agents.status} as "status",
            ${agents.reportsTo} as "reportsTo"
          from ${agents}
          where ${agents.companyId} = ${companyId}
        ) t
      )`
    : sql`'[]'::json`;
}

function reviewAttentionUsersJsonExpr(
  loadUsers: boolean,
  loadIssues: boolean,
  knownUserIds?: string[],
): SQL {
  if (!loadUsers) return sql`'[]'::json`;
  return loadIssues
    ? sql`(
          select coalesce(json_agg(t), '[]'::json)
          from (
            select ${authUsers.id} as "id", ${authUsers.name} as "name"
            from ${authUsers}
            where ${authUsers.id} in (
              select "assigneeUserId"
              from _review_issues
              where "assigneeUserId" is not null
              union
              select "executionState" -> 'currentParticipant' ->> 'userId'
              from _review_issues
              where jsonb_typeof("executionState") = 'object'
                and jsonb_typeof("executionState" -> 'currentParticipant') = 'object'
                and jsonb_typeof("executionState" -> 'currentParticipant' -> 'userId') = 'string'
            )
          ) t
        )`
    : sql`(
          select coalesce(json_agg(t), '[]'::json)
          from (
            select ${authUsers.id} as "id", ${authUsers.name} as "name"
            from ${authUsers}
            where ${authUsers.id} = any(${sql.param(knownUserIds ?? [])}::text[])
          ) t
        )`;
}

type ConsolidatedReviewAttentionSourceProbe = {
  activeRuns: boolean;
  activeWakeTargets: boolean;
  toolActionRequests: boolean;
  runLinkedToolWakes: boolean;
  interactions: boolean;
  approvals: boolean;
  recoveryActions: boolean;
  recoveryIssues: boolean;
};

// One indexed round trip decides which optional fact subqueries in the
// consolidated review-attention bundle are provably empty for these targets.
// Every probe is a pure over-approximate existence check over the company/target
// predicate the omitted SQL reads, so skipping an empty subquery cannot change
// classification. Only requested probes are rendered into the statement.
async function probeConsolidatedReviewAttentionSources(
  dbOrTx: ReviewAttentionDb,
  companyId: string,
  targets: {
    targetReviewIds: string[];
    uuidTargetReviewIds: string[];
    toolActionKeyIssueIds: string[];
    activeRunUuidIds: string[] | undefined;
  },
  needed: {
    activeRuns: boolean;
    activeWakeTargets: boolean;
    toolActionRequests: boolean;
    runLinkedToolWakes: boolean;
    interactions: boolean;
    approvals: boolean;
    recoveryActions: boolean;
    recoveryIssues: boolean;
  },
  base?: ReviewAttentionBaseLoad,
): Promise<{ probe: ConsolidatedReviewAttentionSourceProbe; base: {
  reviewIssues: unknown;
  agents: unknown;
  users: unknown;
} | null }> {
  const { targetReviewIds, uuidTargetReviewIds, toolActionKeyIssueIds, activeRunUuidIds } = targets;
  const activeRunsProbe = needed.activeRuns
    ? sql`exists (
        select 1 from ${heartbeatRuns}
        where ${heartbeatRuns.companyId} = ${companyId}
          and ${heartbeatRuns.status} IN ('queued', 'running')
      )`
    : sql`false`;
  const activeWakeTargetsProbe = needed.activeWakeTargets && targetReviewIds.length > 0
    ? sql`exists (
        select 1 from ${agentWakeupRequests}
        where ${agentWakeupRequests.companyId} = ${companyId}
          and ${activeWakeupRequestStatusCondition()}
          and (
            (${agentWakeupRequests.payload} ->> 'issueId') = any(${sql.param(targetReviewIds)}::text[])
            or (
              (${agentWakeupRequests.payload} ->> 'issueId') is null
              and coalesce(
                ${agentWakeupRequests.payload} ->> 'taskId',
                ${agentWakeupRequests.payload} -> '_fructaWakeContext' ->> 'issueId',
                ${agentWakeupRequests.payload} -> '_fructaWakeContext' ->> 'taskId'
              ) = any(${sql.param(targetReviewIds)}::text[])
            )
          )
      )`
    : sql`false`;
  const toolActionRequestsProbe = needed.toolActionRequests
    ? sql`exists (
        select 1 from ${toolActionRequests}
        where ${toolActionRequests.companyId} = ${companyId}
      )`
    : sql`false`;
  const runLinkedToolWakesProbe = needed.runLinkedToolWakes && toolActionKeyIssueIds.length > 0
    ? sql`exists (
        select 1 from ${agentWakeupRequests}
        where ${agentWakeupRequests.companyId} = ${companyId}
          and ${agentWakeupRequests.idempotencyKey} LIKE 'tool-action-response:%'
          and ${agentWakeupRequests.status} NOT IN ('skipped', 'failed', 'cancelled')
          and ${
            activeRunUuidIds === undefined
              ? sql`exists (
                  select 1 from ${heartbeatRuns}
                  where ${heartbeatRuns.companyId} = ${companyId}
                    and ${heartbeatRuns.status} IN ('queued', 'running')
                    and ${heartbeatRuns.id} = ${agentWakeupRequests.runId}
                )`
              : activeRunUuidIds.length > 0
                ? sql`${agentWakeupRequests.runId} = any(${sql.param(activeRunUuidIds)}::uuid[])`
                : sql`false`
          }
      )`
    : sql`false`;
  const interactionsProbe = needed.interactions && uuidTargetReviewIds.length > 0
    ? sql`exists (
        select 1 from ${issueThreadInteractions}
        where ${issueThreadInteractions.companyId} = ${companyId}
          and ${issueThreadInteractions.status} = 'pending'
          and ${issueThreadInteractions.issueId} = any(${sql.param(uuidTargetReviewIds)}::uuid[])
      )`
    : sql`false`;
  const approvalsProbe = needed.approvals && uuidTargetReviewIds.length > 0
    ? sql`exists (
        select 1 from ${issueApprovals}
        inner join ${approvals} on ${issueApprovals.approvalId} = ${approvals.id}
        where ${issueApprovals.companyId} = ${companyId}
          and ${approvals.companyId} = ${companyId}
          and ${approvals.status} IN ('pending', 'revision_requested')
          and ${issueApprovals.issueId} = any(${sql.param(uuidTargetReviewIds)}::uuid[])
      )`
    : sql`false`;
  const recoveryActionsProbe = needed.recoveryActions && uuidTargetReviewIds.length > 0
    ? sql`exists (
        select 1 from ${issueRecoveryActions}
        where ${issueRecoveryActions.companyId} = ${companyId}
          and ${issueRecoveryActions.status} IN ('active', 'escalated')
          and ${issueRecoveryActions.sourceIssueId} = any(${sql.param(uuidTargetReviewIds)}::uuid[])
      )`
    : sql`false`;
  const recoveryIssuesProbe = needed.recoveryIssues
    ? sql`exists (
        select 1 from ${issues}
        where ${issues.companyId} = ${companyId}
          and ${issues.originKind} IN ('harness_liveness_escalation', 'stranded_issue_recovery')
      )`
    : sql`false`;

  const baseCtes = base?.loadIssues
    ? [reviewIssuesMaterializedCte(companyId, uuidTargetReviewIds)]
    : [];
  const baseWithClause = baseCtes.length > 0 ? sql`with ${sql.join(baseCtes, sql`, `)}` : sql``;
  const [row] = await dbOrTx
    .select({
      activeRuns: sql<boolean>`_review_attention_source_probe."activeRuns"`,
      activeWakeTargets: sql<boolean>`_review_attention_source_probe."activeWakeTargets"`,
      toolActionRequests: sql<boolean>`_review_attention_source_probe."toolActionRequests"`,
      runLinkedToolWakes: sql<boolean>`_review_attention_source_probe."runLinkedToolWakes"`,
      interactions: sql<boolean>`_review_attention_source_probe."interactions"`,
      approvals: sql<boolean>`_review_attention_source_probe."approvals"`,
      recoveryActions: sql<boolean>`_review_attention_source_probe."recoveryActions"`,
      recoveryIssues: sql<boolean>`_review_attention_source_probe."recoveryIssues"`,
      reviewIssues: sql<unknown>`_review_attention_source_probe."reviewIssues"`,
      agents: sql<unknown>`_review_attention_source_probe."agents"`,
      users: sql<unknown>`_review_attention_source_probe."users"`,
    })
    .from(sql`(
      ${baseWithClause}
      select
        ${activeRunsProbe} as "activeRuns",
        ${activeWakeTargetsProbe} as "activeWakeTargets",
        ${toolActionRequestsProbe} as "toolActionRequests",
        ${runLinkedToolWakesProbe} as "runLinkedToolWakes",
        ${interactionsProbe} as "interactions",
        ${approvalsProbe} as "approvals",
        ${recoveryActionsProbe} as "recoveryActions",
        ${recoveryIssuesProbe} as "recoveryIssues",
        ${reviewIssuesJsonExpr(base?.loadIssues ?? false)} as "reviewIssues",
        ${reviewAttentionAgentsJsonExpr(base?.loadAgents ?? false, companyId)} as "agents",
        ${reviewAttentionUsersJsonExpr(
          base?.loadUsers ?? false,
          base?.loadIssues ?? false,
          base?.knownUserIds,
        )} as "users"
    ) as _review_attention_source_probe`);
  return {
    probe: {
      activeRuns: row?.activeRuns === true,
      activeWakeTargets: row?.activeWakeTargets === true,
      toolActionRequests: row?.toolActionRequests === true,
      runLinkedToolWakes: row?.runLinkedToolWakes === true,
      interactions: row?.interactions === true,
      approvals: row?.approvals === true,
      recoveryActions: row?.recoveryActions === true,
      recoveryIssues: row?.recoveryIssues === true,
    },
    base: base
      ? {
          reviewIssues: row?.reviewIssues,
          agents: row?.agents,
          users: row?.users,
        }
      : null,
  };
}

type RawConsolidatedReviewAttentionBundle = {
  reviewIssues?: unknown;
  activeRuns?: unknown;
  activeWakes?: unknown;
  undeliveredToolDeliveries?: unknown;
  runLinkedToolWakes?: unknown;
  agents?: unknown;
  interactions?: unknown;
  approvals?: unknown;
  recoveryActions?: unknown;
  recoveryIssues?: unknown;
  users?: unknown;
};

function parseConsolidatedReviewAttentionBundle(
  bundle: RawConsolidatedReviewAttentionBundle | undefined,
) {
  return {
    reviewIssues: parseJsonArray<RawSelectedReviewIssue>(bundle?.reviewIssues).map((row) => ({
      ...row,
      monitorNextCheckAt: parseNullableJsonDate(row.monitorNextCheckAt),
      updatedAt: parseJsonDate(row.updatedAt),
    })),
    activeRuns: parseJsonArray<RawWithDate<ActiveRunFact>>(bundle?.activeRuns).map((row) => ({
      ...row,
      createdAt: parseJsonDate(row.createdAt),
    })),
    activeWakes: parseJsonArray<RawWithDate<ActiveWakeFact>>(bundle?.activeWakes).map((row) => ({
      ...row,
      createdAt: parseJsonDate(row.createdAt),
    })),
    undeliveredToolDeliveries: parseJsonArray<RawWithDate<ToolDeliveryCandidateFact>>(
      bundle?.undeliveredToolDeliveries,
    ).map((row) => ({
      ...row,
      createdAt: parseJsonDate(row.createdAt),
    })),
    runLinkedToolWakes: parseJsonArray<RunLinkedToolWakeFact>(bundle?.runLinkedToolWakes),
    agents: parseJsonArray<ReviewAttentionAgentRow>(bundle?.agents),
    interactions: parseJsonArray<RawWithDate<InteractionFact>>(bundle?.interactions).map((row) => ({
      ...row,
      createdAt: parseJsonDate(row.createdAt),
    })),
    approvals: parseJsonArray<RawWithDate<ReviewAttentionFactRow>>(bundle?.approvals).map((row) => ({
      ...row,
      createdAt: parseJsonDate(row.createdAt),
    })),
    recoveryActions: parseJsonArray<RawWithDate<ReviewAttentionFactRow>>(
      bundle?.recoveryActions,
    ).map((row) => ({
      ...row,
      createdAt: parseJsonDate(row.createdAt),
    })),
    recoveryIssues: parseJsonArray<RawWithDate<RecoveryIssueFact>>(bundle?.recoveryIssues).map((row) => ({
      ...row,
      createdAt: parseJsonDate(row.createdAt),
    })),
    users: parseJsonArray<UserNameFact>(bundle?.users),
  };
}

export async function loadConsolidatedReviewAttentionFacts(
  dbOrTx: ReviewAttentionDb,
  companyId: string,
  targetReviewIds: string[],
  options: {
    loadIssues: boolean;
    loadAgents: boolean;
    loadApprovals: boolean;
    loadRecoveryActions: boolean;
    loadActiveRuns?: boolean;
    loadActiveWakes?: boolean;
    loadRunLinkedToolWakes?: boolean;
    activeRunIds?: string[];
    toolActionReviewIds?: string[];
    loadUndeliveredToolDeliveries?: boolean;
    undeliveredToolDeliveryIssueIds?: string[];
    loadInteractions?: boolean;
    loadStrandedRecoveryIssues?: boolean;
    loadLivenessEscalations?: boolean;
    skipUserNames?: boolean;
    knownUserIds?: string[];
  },
) {
  const emptyJson = sql<unknown>`'[]'::json`;
  const hasTargets = targetReviewIds.length > 0;
  const uuidTargetReviewIds = targetReviewIds.filter((id) => CANONICAL_UUID_RE.test(id));
  const hasUuidTargets = uuidTargetReviewIds.length > 0;
  const loadIssues = options.loadIssues && hasUuidTargets;
  const loadAgents = options.loadAgents;
  const wantsActiveRuns = options.loadActiveRuns !== false && hasTargets;
  const wantsActiveWakes = options.loadActiveWakes !== false && hasTargets;
  const toolActionKeyIssueIds = (options.toolActionReviewIds ?? targetReviewIds).filter((id) =>
    CANONICAL_UUID_RE.test(id),
  );
  const activeRunUuidIds =
    options.activeRunIds !== undefined
      ? options.activeRunIds.filter((id) => CANONICAL_UUID_RE.test(id))
      : undefined;
  const hasActiveRunsForToolWakes =
    activeRunUuidIds === undefined || activeRunUuidIds.length > 0;
  const wantsActiveToolActionWakes = wantsActiveWakes && toolActionKeyIssueIds.length > 0;
  const wantsRunLinkedToolWakes =
    options.loadRunLinkedToolWakes !== false &&
    hasTargets &&
    hasActiveRunsForToolWakes &&
    toolActionKeyIssueIds.length > 0;
  const undeliveredToolDeliveryIssueIds = (
    options.undeliveredToolDeliveryIssueIds ?? targetReviewIds
  ).filter((id) => CANONICAL_UUID_RE.test(id));
  const wantsUndeliveredToolDeliveries =
    options.loadUndeliveredToolDeliveries !== false &&
    hasTargets &&
    undeliveredToolDeliveryIssueIds.length > 0;
  const wantsInteractions = options.loadInteractions !== false && hasUuidTargets;
  const wantsApprovals = options.loadApprovals && hasUuidTargets;
  const wantsRecoveryActions = options.loadRecoveryActions && hasUuidTargets;
  const wantsStrandedRecoveryIssues = options.loadStrandedRecoveryIssues !== false && hasTargets;
  const wantsLivenessEscalations = options.loadLivenessEscalations !== false && hasTargets;
  const hasKnownUsers =
    !options.skipUserNames &&
    !loadIssues &&
    Boolean(options.knownUserIds && options.knownUserIds.length > 0);
  const loadUsers = !options.skipUserNames && (loadIssues || hasKnownUsers);

  const needsQuery =
    loadIssues ||
    loadAgents ||
    wantsActiveRuns ||
    wantsActiveWakes ||
    wantsRunLinkedToolWakes ||
    wantsUndeliveredToolDeliveries ||
    wantsInteractions ||
    wantsApprovals ||
    wantsRecoveryActions ||
    wantsStrandedRecoveryIssues ||
    wantsLivenessEscalations ||
    loadUsers;

  if (!needsQuery) {
    return {
      reviewIssues: [],
      activeRuns: [],
      activeWakes: [],
      undeliveredToolDeliveries: [],
      runLinkedToolWakes: [],
      agents: [],
      interactions: [],
      approvals: [],
      recoveryActions: [],
      recoveryIssues: [],
      users: [],
    };
  }

  const probeNeeded = {
    activeRuns: wantsActiveRuns,
    activeWakeTargets: wantsActiveWakes,
    toolActionRequests:
      wantsUndeliveredToolDeliveries ||
      wantsActiveToolActionWakes ||
      wantsRunLinkedToolWakes,
    runLinkedToolWakes: wantsRunLinkedToolWakes,
    interactions: wantsInteractions,
    approvals: wantsApprovals,
    recoveryActions: wantsRecoveryActions,
    recoveryIssues: wantsStrandedRecoveryIssues || wantsLivenessEscalations,
  };
  const hasProbe = Object.values(probeNeeded).some(Boolean);
  const baseNeeded = loadIssues || loadAgents || loadUsers;
  const probed = hasProbe
    ? await probeConsolidatedReviewAttentionSources(
        dbOrTx,
        companyId,
        { targetReviewIds, uuidTargetReviewIds, toolActionKeyIssueIds, activeRunUuidIds },
        probeNeeded,
        baseNeeded
          ? { loadIssues, loadAgents, loadUsers, knownUserIds: options.knownUserIds }
          : undefined,
      )
    : null;
  const sourceProbe = probed?.probe ?? {
    activeRuns: true,
    activeWakeTargets: true,
    toolActionRequests: true,
    runLinkedToolWakes: true,
    interactions: true,
    approvals: true,
    recoveryActions: true,
    recoveryIssues: true,
  };
  const probedBase = probed?.base
    ? parseConsolidatedReviewAttentionBundle(probed.base)
    : null;
  const loadActiveRuns = wantsActiveRuns && sourceProbe.activeRuns;
  const loadActiveWakePayloadBranches = wantsActiveWakes && sourceProbe.activeWakeTargets;
  const loadActiveToolActionWakes =
    wantsActiveToolActionWakes && sourceProbe.toolActionRequests;
  const loadActiveWakes = loadActiveWakePayloadBranches || loadActiveToolActionWakes;
  const loadRunLinkedToolWakes =
    wantsRunLinkedToolWakes &&
    sourceProbe.toolActionRequests &&
    sourceProbe.runLinkedToolWakes;
  const loadUndeliveredToolDeliveries =
    wantsUndeliveredToolDeliveries && sourceProbe.toolActionRequests;
  const loadInteractions = wantsInteractions && sourceProbe.interactions;
  const loadApprovals = wantsApprovals && sourceProbe.approvals;
  const loadRecoveryActions = wantsRecoveryActions && sourceProbe.recoveryActions;
  const loadStrandedRecoveryIssues =
    wantsStrandedRecoveryIssues && sourceProbe.recoveryIssues;
  const loadLivenessEscalations =
    wantsLivenessEscalations && sourceProbe.recoveryIssues;

  const hasFacts =
    loadActiveRuns ||
    loadActiveWakes ||
    loadRunLinkedToolWakes ||
    loadUndeliveredToolDeliveries ||
    loadInteractions ||
    loadApprovals ||
    loadRecoveryActions ||
    loadStrandedRecoveryIssues ||
    loadLivenessEscalations;

  if (!hasFacts && (probed !== null || !baseNeeded)) {
    return {
      reviewIssues: [],
      activeRuns: [],
      activeWakes: [],
      undeliveredToolDeliveries: [],
      runLinkedToolWakes: [],
      agents: [],
      interactions: [],
      approvals: [],
      recoveryActions: [],
      recoveryIssues: [],
      users: [],
      ...(probedBase ?? {}),
    };
  }

  // Base facts (review issue rows, agents, users) were already read in the
  // probe round trip when a probe ran; the fact bundle then omits them.
  const bundleLoadIssues = !hasProbe && loadIssues;
  const bundleLoadAgents = !hasProbe && loadAgents;
  const bundleLoadUsers = !hasProbe && loadUsers;

  const ctes: SQL[] = [];
  if (bundleLoadIssues) {
    ctes.push(reviewIssuesMaterializedCte(companyId, uuidTargetReviewIds));
  }
  if (loadActiveRuns) {
    const activeRunBranches: SQL[] = [];
    if (hasUuidTargets) {
      activeRunBranches.push(sql`(
            select
              ${heartbeatRuns.id} as "id",
              ${heartbeatRuns.companyId} as "companyId",
              ${heartbeatRuns.nativeIssueId}::text as "issueId",
              ${heartbeatRuns.agentId} as "agentId",
              ${heartbeatRuns.status} as "status",
              ${heartbeatRuns.createdAt} as "createdAt"
            from ${heartbeatRuns}
            where ${heartbeatRuns.companyId} = ${companyId}
              and ${heartbeatRuns.status} IN ('queued', 'running')
              and ${heartbeatRuns.nativeIssueId} is not null
              and ${heartbeatRuns.nativeIssueId} = any(${sql.param(uuidTargetReviewIds)}::uuid[])
          )`);
      activeRunBranches.push(sql`(
            select
              ${heartbeatRuns.id} as "id",
              ${heartbeatRuns.companyId} as "companyId",
              ${heartbeatRuns.issueId}::text as "issueId",
              ${heartbeatRuns.agentId} as "agentId",
              ${heartbeatRuns.status} as "status",
              ${heartbeatRuns.createdAt} as "createdAt"
            from ${heartbeatRuns}
            where ${heartbeatRuns.companyId} = ${companyId}
              and ${heartbeatRuns.status} IN ('queued', 'running')
              and ${heartbeatRuns.nativeIssueId} is null
              and ${heartbeatRuns.issueId} = any(${sql.param(uuidTargetReviewIds)}::uuid[])
          )`);
    }
    activeRunBranches.push(sql`(
          select
            ${heartbeatRuns.id} as "id",
            ${heartbeatRuns.companyId} as "companyId",
            coalesce(
              ${heartbeatRuns.contextSnapshot} ->> 'issueId',
              ${heartbeatRuns.contextSnapshot} ->> 'taskId'
            ) as "issueId",
            ${heartbeatRuns.agentId} as "agentId",
            ${heartbeatRuns.status} as "status",
            ${heartbeatRuns.createdAt} as "createdAt"
          from ${heartbeatRuns}
          where ${heartbeatRuns.companyId} = ${companyId}
            and ${heartbeatRuns.status} IN ('queued', 'running')
            and ${heartbeatRuns.nativeIssueId} is null
            and ${heartbeatRuns.issueId} is null
            and coalesce(
              ${heartbeatRuns.contextSnapshot} ->> 'issueId',
              ${heartbeatRuns.contextSnapshot} ->> 'taskId'
            ) = any(${sql.param(targetReviewIds)}::text[])
        )`);
    ctes.push(sql`_active_runs as materialized (
          ${sql.join(activeRunBranches, sql` union all `)}
        )`);
  }
  if (loadActiveToolActionWakes) {
    ctes.push(sql`_active_tool_action_wakes as materialized (
          select
            ${agentWakeupRequests.id} as "id",
            ${agentWakeupRequests.companyId} as "companyId",
            coalesce(
              ${agentWakeupRequests.payload} ->> 'issueId',
              ${agentWakeupRequests.payload} ->> 'taskId',
              ${agentWakeupRequests.payload} -> '_fructaWakeContext' ->> 'issueId',
              ${agentWakeupRequests.payload} -> '_fructaWakeContext' ->> 'taskId'
            ) as "issueId",
            ${agentWakeupRequests.agentId} as "agentId",
            ${agentWakeupRequests.status} as "status",
            ${agentWakeupRequests.reason} as "reason",
            ${agentWakeupRequests.idempotencyKey} as "idempotencyKey",
            ${agentWakeupRequests.runId} as "runId",
            ${agentWakeupRequests.requestedAt} as "createdAt",
            ${toolActionRequestIdFromKeyExpr(sql`${agentWakeupRequests.idempotencyKey}`)} as "toolActionRequestId"
          from ${agentWakeupRequests}
          where ${agentWakeupRequests.companyId} = ${companyId}
            and ${activeWakeupRequestStatusCondition()}
            and ${agentWakeupRequests.idempotencyKey} LIKE 'tool-action-response:%'
            and ${agentWakeupRequests.status} NOT IN ('skipped', 'failed', 'cancelled')
        )`);
  }
  if (loadUndeliveredToolDeliveries) {
    ctes.push(sql`_undelivered_tool_deliveries as materialized (
          select
            tool_action_deliveries.action_request_id as "actionRequestId",
            tool_action_deliveries.company_id as "companyId",
            tool_action_deliveries.issue_id as "issueId",
            tool_action_deliveries.interaction_id as "interactionId",
            tool_action_deliveries.created_at as "createdAt",
            tool_action_requests.requested_by_agent_id as "agentId"
          from tool_action_deliveries
          inner join tool_action_requests
            on tool_action_requests.id = tool_action_deliveries.action_request_id
            and tool_action_requests.company_id = ${companyId}
            and tool_action_requests.issue_id = any(${sql.param(undeliveredToolDeliveryIssueIds)}::uuid[])
          where tool_action_deliveries.company_id = ${companyId}
            and tool_action_deliveries.delivered_at is null
        )`);
  }
  const withClause = ctes.length > 0 ? sql`with ${sql.join(ctes, sql`, `)}` : sql``;

  const reviewIssuesExpr = reviewIssuesJsonExpr(bundleLoadIssues);

  const activeRunsExpr = loadActiveRuns
    ? sql`(select coalesce(json_agg(t), '[]'::json) from _active_runs t)`
    : emptyJson;

  const fallbackWakeIssueIdExpr = sql`coalesce(
    ${agentWakeupRequests.payload} ->> 'taskId',
    ${agentWakeupRequests.payload} -> '_fructaWakeContext' ->> 'issueId',
    ${agentWakeupRequests.payload} -> '_fructaWakeContext' ->> 'taskId'
  )`;
  const activeWakeColumns = (issueIdExpr: SQL) => sql`
    ${agentWakeupRequests.id} as "id",
    ${agentWakeupRequests.companyId} as "companyId",
    ${issueIdExpr} as "issueId",
    ${agentWakeupRequests.agentId} as "agentId",
    ${agentWakeupRequests.status} as "status",
    ${agentWakeupRequests.reason} as "reason",
    ${agentWakeupRequests.idempotencyKey} as "idempotencyKey",
    ${agentWakeupRequests.runId} as "runId",
    ${agentWakeupRequests.requestedAt} as "createdAt"`;

  const activeWakeBranches: SQL[] = loadActiveWakePayloadBranches
    ? [
        sql`(
          select ${activeWakeColumns(sql`${agentWakeupRequests.payload} ->> 'issueId'`)}
          from ${agentWakeupRequests}
          where ${agentWakeupRequests.companyId} = ${companyId}
            and ${activeWakeupRequestStatusCondition()}
            and (${agentWakeupRequests.payload} ->> 'issueId') = any(${sql.param(targetReviewIds)}::text[])
        )`,
        sql`(
          select ${activeWakeColumns(fallbackWakeIssueIdExpr)}
          from ${agentWakeupRequests}
          where ${agentWakeupRequests.companyId} = ${companyId}
            and ${activeWakeupRequestStatusCondition()}
            and (${agentWakeupRequests.payload} ->> 'issueId') is null
            and ${fallbackWakeIssueIdExpr} = any(${sql.param(targetReviewIds)}::text[])
        )`,
      ]
    : [];
  if (loadActiveToolActionWakes) {
    activeWakeBranches.push(sql`(
      select
        w."id",
        w."companyId",
        w."issueId",
        w."agentId",
        w."status",
        w."reason",
        w."idempotencyKey",
        w."runId",
        w."createdAt"
      from _active_tool_action_wakes w
      inner join tool_action_requests
        on tool_action_requests.id = w."toolActionRequestId"
        and tool_action_requests.company_id = ${companyId}
        and tool_action_requests.issue_id = any(${sql.param(toolActionKeyIssueIds)}::uuid[])
      where exists (select 1 from _active_tool_action_wakes)
        and w."toolActionRequestId" is not null
    )`);
  }

  const activeWakesExpr = loadActiveWakes
    ? sql`(
          select coalesce(json_agg(t), '[]'::json)
          from (
            select distinct on (w."id")
              w."id",
              w."companyId",
              w."issueId",
              w."agentId",
              w."status",
              w."reason",
              w."idempotencyKey",
              w."runId",
              w."createdAt"
            from (
              ${sql.join(activeWakeBranches, sql` union all `)}
            ) w
            order by w."id"
          ) t
        )`
    : emptyJson;

  const runLinkedToolWakesExpr = loadRunLinkedToolWakes
    ? activeRunUuidIds !== undefined
      ? sql`(
          select coalesce(json_agg(t), '[]'::json)
          from (
            select
              w."id",
              w."runId",
              w."idempotencyKey"
            from (
              select
                agent_wakeup_requests.id as "id",
                agent_wakeup_requests.run_id as "runId",
                agent_wakeup_requests.idempotency_key as "idempotencyKey",
                ${toolActionRequestIdFromKeyExpr(sql`agent_wakeup_requests.idempotency_key`)} as "toolActionRequestId"
              from agent_wakeup_requests
              where agent_wakeup_requests.company_id = ${companyId}
                and agent_wakeup_requests.run_id is not null
                and agent_wakeup_requests.run_id = any(${sql.param(activeRunUuidIds)}::uuid[])
                and agent_wakeup_requests.idempotency_key LIKE 'tool-action-response:%'
                and agent_wakeup_requests.status NOT IN ('skipped', 'failed', 'cancelled')
            ) w
            inner join tool_action_requests
              on tool_action_requests.id = w."toolActionRequestId"
              and tool_action_requests.company_id = ${companyId}
              and tool_action_requests.issue_id = any(${sql.param(toolActionKeyIssueIds)}::uuid[])
            where w."toolActionRequestId" is not null
          ) t
        )`
      : sql`(
          select coalesce(json_agg(t), '[]'::json)
          from (
            select
              w."id",
              w."runId",
              w."idempotencyKey"
            from (
              select
                agent_wakeup_requests.id as "id",
                agent_wakeup_requests.run_id as "runId",
                agent_wakeup_requests.idempotency_key as "idempotencyKey",
                ${toolActionRequestIdFromKeyExpr(sql`agent_wakeup_requests.idempotency_key`)} as "toolActionRequestId"
              from heartbeat_runs
              inner join agent_wakeup_requests
                on agent_wakeup_requests.company_id = ${companyId}
                and agent_wakeup_requests.run_id is not null
                and agent_wakeup_requests.run_id = heartbeat_runs.id
                and agent_wakeup_requests.idempotency_key LIKE 'tool-action-response:%'
                and agent_wakeup_requests.status NOT IN ('skipped', 'failed', 'cancelled')
              where heartbeat_runs.company_id = ${companyId}
                and heartbeat_runs.status IN ('queued', 'running')
            ) w
            inner join tool_action_requests
              on tool_action_requests.id = w."toolActionRequestId"
              and tool_action_requests.company_id = ${companyId}
              and tool_action_requests.issue_id = any(${sql.param(toolActionKeyIssueIds)}::uuid[])
            where w."toolActionRequestId" is not null
          ) t
        )`
    : emptyJson;

  const agentsExpr = reviewAttentionAgentsJsonExpr(bundleLoadAgents, companyId);

  const interactionsExpr = loadInteractions
    ? sql`(
          select coalesce(json_agg(t), '[]'::json)
          from (
            select
              ${issueThreadInteractions.id} as "id",
              ${issueThreadInteractions.companyId} as "companyId",
              ${issueThreadInteractions.issueId} as "issueId",
              ${issueThreadInteractions.status} as "status",
              ${issueThreadInteractions.kind} as "kind",
              ${issueThreadInteractions.createdByAgentId} as "createdByAgentId",
              ${issueThreadInteractions.sourceRunId} as "sourceRunId",
              ${issueThreadInteractions.addresseeAgentId} as "addresseeAgentId",
              ${issueThreadInteractions.effectiveResolverPolicy} as "effectiveResolverPolicy",
              ${issueThreadInteractions.resolverPolicyProvenance} as "resolverPolicyProvenance",
              ${issueThreadInteractions.createdAt} as "createdAt"
            from ${issueThreadInteractions}
            where ${issueThreadInteractions.companyId} = ${companyId}
              and ${issueThreadInteractions.status} = 'pending'
              and ${issueThreadInteractions.issueId} = any(${sql.param(uuidTargetReviewIds)}::uuid[])
          ) t
        )`
    : emptyJson;

  const approvalsExpr = loadApprovals
    ? sql`(
        select coalesce(json_agg(t), '[]'::json)
        from (
          select
            approvals.id as "id",
            issue_approvals.company_id as "companyId",
            issue_approvals.issue_id as "issueId",
            approvals.status as "status",
            approvals.created_at as "createdAt"
          from issue_approvals
          inner join approvals on issue_approvals.approval_id = approvals.id
          where issue_approvals.company_id = ${companyId}
            and approvals.company_id = ${companyId}
            and approvals.status IN ('pending', 'revision_requested')
            and issue_approvals.issue_id = any(${sql.param(uuidTargetReviewIds)}::uuid[])
        ) t
      )`
    : emptyJson;

  const recoveryActionsExpr = loadRecoveryActions
    ? sql`(
        select coalesce(json_agg(t), '[]'::json)
        from (
          select
            ${issueRecoveryActions.id} as "id",
            ${issueRecoveryActions.companyId} as "companyId",
            ${issueRecoveryActions.sourceIssueId} as "issueId",
            ${issueRecoveryActions.status} as "status",
            ${issueRecoveryActions.createdAt} as "createdAt"
          from ${issueRecoveryActions}
          where ${issueRecoveryActions.companyId} = ${companyId}
            and ${issueRecoveryActions.status} IN ('active', 'escalated')
            and ${issueRecoveryActions.sourceIssueId} = any(${sql.param(uuidTargetReviewIds)}::uuid[])
        ) t
      )`
    : emptyJson;

  const strandedRecoverySelect = activeRecoveryIssuesSelect(
    companyId,
    "stranded_issue_recovery",
    targetReviewIds,
  );

  const livenessEscalationSelect = activeRecoveryIssuesSelect(
    companyId,
    "harness_liveness_escalation",
  );

  const recoveryIssuesExpr =
    !loadStrandedRecoveryIssues && !loadLivenessEscalations
      ? emptyJson
      : loadStrandedRecoveryIssues && loadLivenessEscalations
        ? sql`(
              select coalesce(json_agg(t), '[]'::json)
              from ((${strandedRecoverySelect}) union all (${livenessEscalationSelect})) t
            )`
        : loadStrandedRecoveryIssues
          ? sql`(select coalesce(json_agg(t), '[]'::json) from (${strandedRecoverySelect}) t)`
          : sql`(select coalesce(json_agg(t), '[]'::json) from (${livenessEscalationSelect}) t)`;

  const usersExpr = reviewAttentionUsersJsonExpr(
    bundleLoadUsers,
    bundleLoadIssues,
    options.knownUserIds,
  );

  const undeliveredToolDeliveriesExpr = loadUndeliveredToolDeliveries
    ? sql`(
          select coalesce(json_agg(t), '[]'::json)
          from (
            select
              d."actionRequestId" as "id",
              d."companyId" as "companyId",
              d."issueId" as "issueId",
              d."agentId" as "agentId",
              d."createdAt" as "createdAt"
            from _undelivered_tool_deliveries d
            inner join issue_thread_interactions
              on issue_thread_interactions.id = d."interactionId"
              and issue_thread_interactions.company_id = ${companyId}
            inner join issues
              on issues.id = d."issueId"
              and issues.company_id = ${companyId}
              and issues.assignee_agent_id = d."agentId"
            inner join agents
              on agents.id = d."agentId"
              and agents.company_id = ${companyId}
            where exists (select 1 from _undelivered_tool_deliveries)
              and issue_thread_interactions.status <> 'pending'
              and agents.status NOT IN ('paused', 'terminated', 'pending_approval')
          ) t
        )`
    : emptyJson;

  const [bundle] = await dbOrTx
    .select({
      reviewIssues: sql<unknown>`_bundle."reviewIssues"`,
      activeRuns: sql<unknown>`_bundle."activeRuns"`,
      activeWakes: sql<unknown>`_bundle."activeWakes"`,
      undeliveredToolDeliveries: sql<unknown>`_bundle."undeliveredToolDeliveries"`,
      runLinkedToolWakes: sql<unknown>`_bundle."runLinkedToolWakes"`,
      agents: sql<unknown>`_bundle."agents"`,
      interactions: sql<unknown>`_bundle."interactions"`,
      approvals: sql<unknown>`_bundle."approvals"`,
      recoveryActions: sql<unknown>`_bundle."recoveryActions"`,
      recoveryIssues: sql<unknown>`_bundle."recoveryIssues"`,
      users: sql<unknown>`_bundle."users"`,
    })
    .from(sql`(
      ${withClause}
      select
        ${reviewIssuesExpr} as "reviewIssues",
        ${activeRunsExpr} as "activeRuns",
        ${activeWakesExpr} as "activeWakes",
        ${undeliveredToolDeliveriesExpr} as "undeliveredToolDeliveries",
        ${runLinkedToolWakesExpr} as "runLinkedToolWakes",
        ${agentsExpr} as "agents",
        ${interactionsExpr} as "interactions",
        ${approvalsExpr} as "approvals",
        ${recoveryActionsExpr} as "recoveryActions",
        ${recoveryIssuesExpr} as "recoveryIssues",
        ${usersExpr} as "users"
    ) as _bundle`);

  const parsedBundle = parseConsolidatedReviewAttentionBundle(bundle);
  if (!probedBase) return parsedBundle;
  return {
    ...parsedBundle,
    reviewIssues: probedBase.reviewIssues,
    agents: probedBase.agents,
    users: probedBase.users,
  };
}
