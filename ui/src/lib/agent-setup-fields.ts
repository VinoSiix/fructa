import { DEFAULT_CODEX_LOCAL_MODEL } from "@fructa/adapter-codex-local";
import { claudeLocalReasoningEffortsForModel, DEFAULT_CLAUDE_LOCAL_MODEL } from "@fructa/adapter-claude-local";
import { grokLocalReasoningEffortsForModel } from "@fructa/adapter-grok-local";
import { codexReasoningEffortOptions } from "./codex-reasoning-effort";

/** Only controls consumed by each adapter's config builder and runtime belong here. */

export function setupEfforts(adapter: string, model = ""): string[] {
  switch (adapter) {
    case "claude_local":
      return [...claudeLocalReasoningEffortsForModel(model || DEFAULT_CLAUDE_LOCAL_MODEL)];
    case "codex_local":
      return codexReasoningEffortOptions(model || DEFAULT_CODEX_LOCAL_MODEL)
        .map((option) => option.value)
        .filter(Boolean);
    case "pi_local":
      return ["off", "minimal", "low", "medium", "high", "xhigh"];
    case "grok_local":
      return [...grokLocalReasoningEffortsForModel(model)];
    default:
      return [];
  }
}

