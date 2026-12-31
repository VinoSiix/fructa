import { lazy } from "react";
import type { UIAdapterModule } from "../types";
import { createGrokStdoutParser, parseGrokStdoutLine } from "@fructa/adapter-grok-local/ui";
import { buildGrokLocalConfig } from "@fructa/adapter-grok-local/ui";

const GrokLocalConfigFields = lazy(() =>
  import("./config-fields").then((module) => ({ default: module.GrokLocalConfigFields })),
);

export const grokLocalUIAdapter: UIAdapterModule = {
  type: "grok_local",
  label: "Grok Build",
  parseStdoutLine: parseGrokStdoutLine,
  createStdoutParser: createGrokStdoutParser,
  ConfigFields: GrokLocalConfigFields,
  buildAdapterConfig: buildGrokLocalConfig,
};
