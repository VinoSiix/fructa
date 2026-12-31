import { lazy } from "react";
import type { UIAdapterModule } from "../types";
import { parseClaudeStdoutLine } from "@fructa/adapter-claude-local/ui";
import { buildClaudeLocalConfig } from "@fructa/adapter-claude-local/ui";

const ClaudeLocalConfigFields = lazy(() =>
  import("./config-fields").then((module) => ({ default: module.ClaudeLocalConfigFields })),
);

export const claudeLocalUIAdapter: UIAdapterModule = {
  type: "claude_local",
  label: "Claude Code",
  parseStdoutLine: parseClaudeStdoutLine,
  ConfigFields: ClaudeLocalConfigFields,
  buildAdapterConfig: buildClaudeLocalConfig,
};
