import type { UIAdapterModule } from "../types";
import { parseCodexStdoutLine } from "@fructa/adapter-codex-local/ui";
import { CodexLocalConfigFields } from "./lazy-config-fields";
import { buildCodexRunnerConfig } from "./build-config";

export const codexLocalUIAdapter: UIAdapterModule = {
  type: "codex_local",
  label: "Codex",
  parseStdoutLine: parseCodexStdoutLine,
  ConfigFields: CodexLocalConfigFields,
  buildAdapterConfig: buildCodexRunnerConfig,
};
