import { lazy } from "react";
import type { UIAdapterModule } from "../types";
import { parseKimiStdoutLine } from "@fructa/adapter-kimi-local/ui";
import { buildKimiLocalConfig } from "@fructa/adapter-kimi-local/ui";

const KimiLocalConfigFields = lazy(() =>
  import("./config-fields").then((module) => ({ default: module.KimiLocalConfigFields })),
);

export const kimiLocalUIAdapter: UIAdapterModule = {
  type: "kimi_local",
  label: "Kimi Code",
  parseStdoutLine: parseKimiStdoutLine,
  ConfigFields: KimiLocalConfigFields,
  buildAdapterConfig: buildKimiLocalConfig,
  // Kimi streams token-level deltas (~16k per run, ~50x a comparable Claude
  // run): keep a wide transcript window so heartbeats don't drop rendered
  // content mid-run, and render live reasoning as a scrollable log instead of
  // the one-line ticker.
  transcriptPresentation: {
    maxVisibleEntries: 400,
    liveReasoningView: "scrollLog",
  },
};
