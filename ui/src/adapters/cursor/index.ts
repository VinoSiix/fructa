import { lazy } from "react";
import type { UIAdapterModule } from "../types";
import { parseCursorStdoutLine } from "@fructa/adapter-cursor-local/ui";
import { buildCursorLocalConfig } from "@fructa/adapter-cursor-local/ui";

const CursorLocalConfigFields = lazy(() =>
  import("./config-fields").then((module) => ({ default: module.CursorLocalConfigFields })),
);

export const cursorLocalUIAdapter: UIAdapterModule = {
  type: "cursor",
  label: "Cursor",
  parseStdoutLine: parseCursorStdoutLine,
  ConfigFields: CursorLocalConfigFields,
  buildAdapterConfig: buildCursorLocalConfig,
};
