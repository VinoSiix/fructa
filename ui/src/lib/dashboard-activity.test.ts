import { describe, expect, it } from "vitest";
import { isDashboardActivityVisible } from "./dashboard-activity";

describe("dashboard activity filter", () => {
  it("hides automatic system bookkeeping, including unknown system events", () => {
    for (const action of [
      "issue.updated",
      "issue.continued_from_saved_work",
      "issue.status_decision_recorded",
      "cost.reported",
      "cost.accounting_closure_timed_out",
      "agent.identity.created",
      "issue.question_response_delivered",
      "some.future_internal_event",
    ]) {
      expect(isDashboardActivityVisible({ action, actorType: "system" }), action).toBe(false);
    }
  });

  it("keeps user and agent activity and meaningful system events", () => {
    expect(isDashboardActivityVisible({ action: "issue.updated", actorType: "user" })).toBe(true);
    expect(isDashboardActivityVisible({ action: "issue.updated", actorType: "agent" })).toBe(true);
    expect(isDashboardActivityVisible({ action: "issue.comment_added", actorType: "agent" })).toBe(true);
    expect(isDashboardActivityVisible({ action: "issue.created", actorType: "system" })).toBe(true);
    expect(isDashboardActivityVisible({ action: "approval.created", actorType: "system" })).toBe(true);
  });
});
