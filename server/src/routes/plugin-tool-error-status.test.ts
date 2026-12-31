import { describe, expect, it } from "vitest";
import { pluginToolErrorStatus } from "./plugins.js";

describe("pluginToolErrorStatus", () => {
  it("answers plugin input validation errors with 400 instead of 500", () => {
    expect(pluginToolErrorStatus("companyId is required")).toBe(400);
    expect(pluginToolErrorStatus("Wiki path must stay inside AGENTS.md, IDEA.md, raw/, or wiki/: concepts/nope.md")).toBe(400);
    expect(pluginToolErrorStatus('"runContext.runId" must be the UUID of an existing run')).toBe(400);
  });

  it("keeps unexpected plugin failures as 500", () => {
    expect(pluginToolErrorStatus("Unexpected failure while writing the page")).toBe(500);
  });
});
