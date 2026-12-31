import { lazy } from "react";
import type { UIAdapterModule } from "../types";
import { parseOpenClawGatewayStdoutLine } from "@fructa/adapter-openclaw-gateway/ui";
import { buildOpenClawGatewayConfig } from "@fructa/adapter-openclaw-gateway/ui";

const OpenClawGatewayConfigFields = lazy(() =>
  import("./config-fields").then((module) => ({ default: module.OpenClawGatewayConfigFields })),
);

export const openClawGatewayUIAdapter: UIAdapterModule = {
  type: "openclaw_gateway",
  label: "OpenClaw Gateway",
  parseStdoutLine: parseOpenClawGatewayStdoutLine,
  ConfigFields: OpenClawGatewayConfigFields,
  buildAdapterConfig: buildOpenClawGatewayConfig,
};
