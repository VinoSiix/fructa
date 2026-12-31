import { lazy } from "react";
import type { UIAdapterModule } from "../types";
import { parseOpenCodeStdoutLine } from "@fructa/adapter-opencode-local/ui";
import { buildOpenCodeLocalConfig } from "@fructa/adapter-opencode-local/ui";

const OpenCodeLocalConfigFields = lazy(() =>
  import("./config-fields").then((module) => ({ default: module.OpenCodeLocalConfigFields })),
);

export const openCodeLocalUIAdapter: UIAdapterModule = {
  type: "opencode_local",
  label: "OpenCode",
  parseStdoutLine: parseOpenCodeStdoutLine,
  ConfigFields: OpenCodeLocalConfigFields,
  buildAdapterConfig: buildOpenCodeLocalConfig,
};
