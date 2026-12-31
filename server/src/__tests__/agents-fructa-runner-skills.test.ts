import { describe, expect, it } from "vitest";
import { FRUCTA_RUNNER_DEFAULT_MODELS } from "@fructa/adapter-utils/fructa-runner-permissions";
import {
  normalizeFructaOperationalSkillPreference,
  normalizeFructaRunnerAdapterConfig,
  FRUCTA_OPERATIONAL_SKILL_KEY,
  resolveLegacyFructaDesiredSkillNames,
} from "@fructa/adapter-utils/server-utils";

const legacyConfig = {
  fructaSkillSync: {
    desiredSkills: [FRUCTA_OPERATIONAL_SKILL_KEY],
  },
};

describe("fructa_runner operational skill normalization", () => {
  it("applies full-auto native runner defaults at persistence boundaries", () => {
    expect(normalizeFructaRunnerAdapterConfig("fructa_runner", {})).toEqual({
      provider: "codex",
      model: FRUCTA_RUNNER_DEFAULT_MODELS.codex,
      codexPermissionMode: "never",
    });
  });

  it("repairs an existing blank model without replacing an explicit model", () => {
    expect(normalizeFructaRunnerAdapterConfig("fructa_runner", { model: "" }))
      .toMatchObject({ model: FRUCTA_RUNNER_DEFAULT_MODELS.codex });
    expect(normalizeFructaRunnerAdapterConfig("fructa_runner", { model: "gpt-5.5" }))
      .toMatchObject({ model: "gpt-5.5" });
  });

  it("does not replace a non-Codex provider model with the Codex default", () => {
    expect(normalizeFructaRunnerAdapterConfig("fructa_runner", {
      provider: "claude_managed",
      model: "claude-sonnet-5",
    })).toMatchObject({
      provider: "claude_managed",
      model: "claude-sonnet-5",
    });
  });

  it("removes the legacy operational skill while preserving optional skills", () => {
    const normalized = normalizeFructaOperationalSkillPreference("fructa_runner", {
      fructaSkillSync: {
        desiredSkills: [FRUCTA_OPERATIONAL_SKILL_KEY, "company-1/reviewer"],
      },
    });

    expect(normalized).toEqual({
      fructaSkillSync: { desiredSkills: ["company-1/reviewer"] },
    });
  });

  it("restores the required operational skill through the legacy resolver after switching back", () => {
    const normalized = normalizeFructaOperationalSkillPreference("fructa_runner", legacyConfig);
    expect(resolveLegacyFructaDesiredSkillNames(normalized, [{
      key: FRUCTA_OPERATIONAL_SKILL_KEY,
      runtimeName: "fructa",
    }])).toEqual([FRUCTA_OPERATIONAL_SKILL_KEY]);
  });

  it("does not change direct adapter preferences", () => {
    expect(normalizeFructaOperationalSkillPreference("codex_local", legacyConfig)).toBe(legacyConfig);
  });
});
