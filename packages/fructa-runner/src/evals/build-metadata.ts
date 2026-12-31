import { createHash } from "node:crypto";

import { FRUCTA_RUNNER_COMPATIBILITY } from "../compatibility.js";
import {
  PRP_PROTOCOL_MIN_VERSION,
  PRP_PROTOCOL_NAME,
  PRP_PROTOCOL_VERSION,
} from "../protocol/replay-contract.js";
import { canonicalCapabilitySemanticCatalog } from "../semantic-tools/catalog.js";

export const FRUCTA_RUNNER_BUILD_METADATA_SCHEMA =
  "fructa-runner/build-metadata/v1" as const;
export const FRUCTA_RUNNER_NATIVE_EXECUTION_SCHEMA =
  "fructa-runner/native-execution/v1" as const;
export const FRUCTA_RUNNER_EVAL_INTEGRATION_SCHEMA =
  "fructa-runner/evals-integration/v1" as const;
export const FRUCTA_RUNNERD_BUILD_METADATA_SCHEMA =
  "fructa-runner/runnerd-build-metadata/v1" as const;

export const FRUCTA_RUNNER_SEMANTIC_CATALOG_SHA256 =
  `sha256:${createHash("sha256")
    .update(canonicalCapabilitySemanticCatalog())
    .digest("hex")}` as const;

/**
 * App-owned release metadata that Evals pins beside every native attempt.
 * Contract versions are independent from package semver so consumers can give
 * a precise mismatch instead of guessing from a package version.
 */
export const FRUCTA_RUNNER_BUILD_METADATA = Object.freeze({
  schema: FRUCTA_RUNNER_BUILD_METADATA_SCHEMA,
  package: Object.freeze({
    name: FRUCTA_RUNNER_COMPATIBILITY.packageName,
    version: FRUCTA_RUNNER_COMPATIBILITY.packageVersion,
  }),
  contracts: Object.freeze({
    evalIntegration: FRUCTA_RUNNER_COMPATIBILITY.components.evalIntegration,
    nativeExecution: FRUCTA_RUNNER_COMPATIBILITY.components.nativeExecution,
    runnerdArtifact: FRUCTA_RUNNER_COMPATIBILITY.components.runnerdBinary,
    prp: PRP_PROTOCOL_VERSION,
    semanticCatalog: FRUCTA_RUNNER_COMPATIBILITY.components.catalog,
    harnessDriver: FRUCTA_RUNNER_COMPATIBILITY.components.harnessDriver,
    controlPlaneAdapter: FRUCTA_RUNNER_COMPATIBILITY.components.controlPlaneAdapter,
    testkit: FRUCTA_RUNNER_COMPATIBILITY.components.testkit,
  }),
  prp: Object.freeze({
    name: PRP_PROTOCOL_NAME,
    minimumVersion: PRP_PROTOCOL_MIN_VERSION,
    maximumVersion: PRP_PROTOCOL_VERSION,
  }),
  semanticCatalog: Object.freeze({
    version: FRUCTA_RUNNER_COMPATIBILITY.components.catalog,
    sha256: FRUCTA_RUNNER_SEMANTIC_CATALOG_SHA256,
  }),
  runnerd: Object.freeze({
    binaryName: "fructa-runnerd" as const,
    metadataSchema: FRUCTA_RUNNERD_BUILD_METADATA_SCHEMA,
    digestAlgorithm: "sha256" as const,
  }),
});

export type FructaRunnerBuildMetadata = typeof FRUCTA_RUNNER_BUILD_METADATA;
