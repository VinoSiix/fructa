import type { Agent } from "@fructa/shared";
import { describe, expect, it } from "vitest";
import { dashboardCrewRoster } from "./DashboardCrew";

function agent(overrides: Partial<Agent>): Agent {
  return {
    id: "agent-1",
    name: "Agent",
    role: "general",
    status: "active",
    pauseReason: null,
    ...overrides,
  } as unknown as Agent;
}

describe("dashboardCrewRoster", () => {
  it("returns no crew before agents load or for an empty company", () => {
    expect(dashboardCrewRoster(undefined)).toEqual({ visible: [], hiddenCount: 0 });
    expect(dashboardCrewRoster([])).toEqual({ visible: [], hiddenCount: 0 });
  });

  it("keeps real crew and excludes setup drafts and terminated agents", () => {
    const crew = dashboardCrewRoster([
      agent({ id: "paused", status: "paused", pauseReason: "manual" }),
      agent({ id: "setup", status: "paused", pauseReason: "setup" }),
      agent({ id: "terminated", status: "terminated", pauseReason: null }),
      agent({ id: "idle", status: "active", pauseReason: null }),
    ]);
    expect(crew.visible.map((entry) => entry.id)).toEqual(["paused", "idle"]);
    expect(crew.hiddenCount).toBe(0);
  });

  it("caps visible tiles and reports how many more are in the roster", () => {
    const many = Array.from({ length: 9 }, (_, index) => agent({ id: `crew-${index}` }));
    const crew = dashboardCrewRoster(many, 6);
    expect(crew.visible).toHaveLength(6);
    expect(crew.visible[0]?.id).toBe("crew-0");
    expect(crew.hiddenCount).toBe(3);
  });
});
