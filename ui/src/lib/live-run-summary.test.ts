import { describe, expect, it } from "vitest";
import { summarizeActiveRunsByAgent } from "./live-run-summary";

function run(id: string, agentId: string, status: string) {
  return { id, agentId, status };
}

describe("summarizeActiveRunsByAgent", () => {
  it("returns an empty map without active runs", () => {
    expect(summarizeActiveRunsByAgent(undefined).size).toBe(0);
    expect(
      summarizeActiveRunsByAgent([
        run("finished", "eng", "finished"),
        run("failed", "eng", "failed"),
      ]).size,
    ).toBe(0);
  });

  it("labels queued-only work as queued and counts queued turns", () => {
    const map = summarizeActiveRunsByAgent([
      run("q1", "qa", "queued"),
      run("q2", "qa", "queued"),
    ]);
    expect(map.get("qa")).toEqual({ runId: "q1", liveCount: 2, status: "queued" });
  });

  it("prefers a running turn over queued ones regardless of order", () => {
    const queuedFirst = summarizeActiveRunsByAgent([
      run("q1", "eng", "queued"),
      run("q2", "eng", "queued"),
      run("r1", "eng", "running"),
    ]);
    expect(queuedFirst.get("eng")).toEqual({ runId: "r1", liveCount: 1, status: "running" });

    const runningFirst = summarizeActiveRunsByAgent([
      run("r1", "eng", "running"),
      run("q1", "eng", "queued"),
      run("r2", "eng", "running"),
    ]);
    expect(runningFirst.get("eng")).toEqual({ runId: "r1", liveCount: 2, status: "running" });
  });
});
