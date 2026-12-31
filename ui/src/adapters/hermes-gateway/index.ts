import { lazy } from "react";
import type { UIAdapterModule } from "../types";
import { parseStdoutLine as parseHermesGatewayStdoutLine } from "@fructa/hermes-fructa-adapter/gateway/ui";
import { buildSchemaAdapterConfig } from "../schema-config-fields";

const HermesGatewayConfigFields = lazy(() =>
  import("./config-fields").then((module) => ({ default: module.HermesGatewayConfigFields })),
);

export const hermesGatewayUIAdapter: UIAdapterModule = {
  type: "hermes_gateway",
  label: "Hermes Gateway",
  parseStdoutLine: parseHermesGatewayStdoutLine,
  ConfigFields: HermesGatewayConfigFields,
  buildAdapterConfig: buildSchemaAdapterConfig,
};
