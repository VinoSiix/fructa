import { lazy } from "react";
import type { UIAdapterModule } from "../types";
import { parseHttpStdoutLine } from "./parse-stdout";
import { buildHttpConfig } from "./build-config";

const HttpConfigFields = lazy(() =>
  import("./config-fields").then((module) => ({ default: module.HttpConfigFields })),
);

export const httpUIAdapter: UIAdapterModule = {
  type: "http",
  label: "HTTP Webhook",
  parseStdoutLine: parseHttpStdoutLine,
  ConfigFields: HttpConfigFields,
  buildAdapterConfig: buildHttpConfig,
};
