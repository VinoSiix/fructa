import { lazy } from "react";
import type { UIAdapterModule } from "../types";
import { parseGeminiStdoutLine } from "@fructa/adapter-gemini-local/ui";
import { buildGeminiLocalConfig } from "@fructa/adapter-gemini-local/ui";

const GeminiLocalConfigFields = lazy(() =>
  import("./config-fields").then((module) => ({ default: module.GeminiLocalConfigFields })),
);

export const geminiLocalUIAdapter: UIAdapterModule = {
  type: "gemini_local",
  label: "Gemini CLI",
  parseStdoutLine: parseGeminiStdoutLine,
  ConfigFields: GeminiLocalConfigFields,
  buildAdapterConfig: buildGeminiLocalConfig,
};
