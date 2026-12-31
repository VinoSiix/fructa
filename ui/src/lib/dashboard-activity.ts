// Bookkeeping events that are never useful in the dashboard's short summary.
// They remain available in the full activity log.
const INTERNAL_ACTIONS = new Set([
  "issue.status_decision_recorded",
  "recent_tasks.recorded",
  "issue.read_marked",
  "issue.read_unmarked",
  "issue.conversation_opened",
]);

// System events are mostly automatic state tracking. Show only events that
// describe something a person would recognize; hide the rest by default so new
// internal event types don't leak into the dashboard.
const VISIBLE_SYSTEM_ACTIONS = new Set([
  "issue.created",
  "issue.deleted",
  "issue.thread_interaction_created",
  "approval.created",
  "approval.approved",
  "approval.rejected",
  "project.created",
  "agent.created",
  "agent.paused",
  "agent.resumed",
  "agent.terminated",
  "company.created",
  "company.archived",
  "company.reactivated",
  "tool_app.connected",
  "tool_app.oauth_failed",
]);

export function isDashboardActivityVisible(event: { action: string; actorType: string }): boolean {
  if (/lease|heartbeat\.reap|sandbox\.reap/i.test(event.action)) return false;
  if (INTERNAL_ACTIONS.has(event.action)) return false;
  if (event.actorType === "system") return VISIBLE_SYSTEM_ACTIONS.has(event.action);
  return true;
}
