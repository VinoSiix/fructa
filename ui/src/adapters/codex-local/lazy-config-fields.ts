import { lazy } from "react";

export const CodexLocalConfigFields = lazy(() =>
  import("./config-fields").then((module) => ({ default: module.CodexLocalConfigFields })),
);
