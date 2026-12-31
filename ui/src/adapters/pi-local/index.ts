import { lazy } from "react";
import type { UIAdapterModule } from "../types";
import { parsePiStdoutLine } from "@fructa/adapter-pi-local/ui";
import { buildPiLocalConfig } from "@fructa/adapter-pi-local/ui";

const PiLocalConfigFields = lazy(() =>
  import("./config-fields").then((module) => ({ default: module.PiLocalConfigFields })),
);

export const piLocalUIAdapter: UIAdapterModule = {
  type: "pi_local",
  label: "Pi",
  parseStdoutLine: parsePiStdoutLine,
  ConfigFields: PiLocalConfigFields,
  buildAdapterConfig: buildPiLocalConfig,
};
