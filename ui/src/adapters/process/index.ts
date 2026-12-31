import { lazy } from "react";
import type { UIAdapterModule } from "../types";
import { parseProcessStdoutLine } from "./parse-stdout";
import { buildProcessConfig } from "./build-config";

const ProcessConfigFields = lazy(() =>
  import("./config-fields").then((module) => ({ default: module.ProcessConfigFields })),
);

export const processUIAdapter: UIAdapterModule = {
  type: "process",
  label: "Shell Process",
  parseStdoutLine: parseProcessStdoutLine,
  ConfigFields: ProcessConfigFields,
  buildAdapterConfig: buildProcessConfig,
};
