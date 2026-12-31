import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { verifyNativeAcpxInstallation } from "./installation-integrity.js";
import { COPILOT_CLOSURE_SHA256, verifyCopilotInstallation } from "./copilot-installation.js";
import { COPILOT_LAUNCH_ARGUMENTS } from "./copilot-profile.js";
import { QUALIFIED_ACPX_PROFILES } from "./qualified-profiles.js";
import { isSupportedAcpxProfileVersion } from "./profile-compatibility.js";

async function withCopilotTestPlatform<T>(arch: "x64" | "arm64", run: () => Promise<T>): Promise<T> {
  const platformDescriptor = Object.getOwnPropertyDescriptor(process, "platform");
  const archDescriptor = Object.getOwnPropertyDescriptor(process, "arch");
  if (!platformDescriptor || !archDescriptor) throw new Error("Missing process platform descriptors");
  try {
    Object.defineProperty(process, "platform", { ...platformDescriptor, value: "linux" });
    Object.defineProperty(process, "arch", { ...archDescriptor, value: arch });
    return await run();
  } finally {
    try { Object.defineProperty(process, "platform", platformDescriptor); }
    finally { Object.defineProperty(process, "arch", archDescriptor); }
  }
}

vi.mock("./installation-integrity.js", () => ({ verifyNativeAcpxInstallation: vi.fn() }));

describe("Copilot build-owned installation", () => {
  it("decodes earlier profiles but admits only the exact current one", async () => {
    const current = QUALIFIED_ACPX_PROFILES.copilot.agentProfileVersion;
    expect(QUALIFIED_ACPX_PROFILES.copilot.qualificationStatus).toBeUndefined();
    for (let prior = 1; prior < current; prior += 1) {
      expect(isSupportedAcpxProfileVersion("copilot", prior)).toBe(true);
      await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot, agentProfileVersion: prior } as never)).rejects.toThrow("exact pinned");
    }
  });
  it("preserves profile 89 while binding generated contract fields in profile 90", async () => {
    const bytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v89-cursor-cloud-qualification-historical-identity.json", import.meta.url));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("cb47ead842cce769ea97fc93fbed8df9024dfadc47a414ed9df5530c6d5a6bad");
    const prior = JSON.parse(bytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v90-cursor-cloud-qualification-historical-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "nativeRuntimeContextFieldsSourceSha256", "nativeRuntimeContextSourceSha256", "permissionClassifierSourceSha256", "profileCompatibilitySourceSha256", "semanticSidecarSourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 89)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 89, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves profile 88 while binding run attachment activity in profile 89", async () => {
    const bytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v88-cursor-cloud-qualification-historical-identity.json", import.meta.url));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("cd646ba276ce10cf4ef6a633b8a3a82b2efa1b4bac8cf8cad20fcbc0c98e241a");
    const prior = JSON.parse(bytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v89-cursor-cloud-qualification-historical-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "harnessSessionSourceSha256", "profileCompatibilitySourceSha256", "runtimeRequestBridgeSourceSha256", "runtimeRequestFacadeSourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 88)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 88, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves profile 87 while binding merged operation timing in profile 88", async () => {
    const bytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v87-cursor-cloud-qualification-historical-identity.json", import.meta.url));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("217e1d8a641d8716ecad1dca88ee80a717ad0f52f94eb6512b2410119c1b58cd");
    const prior = JSON.parse(bytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v88-cursor-cloud-qualification-historical-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "profileCompatibilitySourceSha256", "runtimeRequestBridgeSourceSha256", "semanticSidecarSourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 87)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 87, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves profile 86 while binding rejected native completion in profile 87", async () => {
    const bytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v86-cursor-cloud-qualification-historical-identity.json", import.meta.url));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("d3bf620f5c38faf2f0578e84bc16fd9ec3bb640fb79ee8de90a956787ef62136");
    const prior = JSON.parse(bytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v87-cursor-cloud-qualification-historical-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "nativeSessionRuntimeSourceSha256", "profileCompatibilitySourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 86)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 86, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves published v65 while binding retained-maintenance waits in v66", async () => {
    const priorBytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v65-identity.json", import.meta.url));
    expect(createHash("sha256").update(priorBytes).digest("hex")).toBe("b2bec8652512ad9e5e00b033efb8a06f3011c58cdb1cfd17760529aca31243ef");
    const prior = JSON.parse(priorBytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v66-sleep-maintenance-historical-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "profileCompatibilitySourceSha256", "runtimeRequestBridgeSourceSha256",
    ]);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    expect(isSupportedAcpxProfileVersion("copilot", 65)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 65, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves the historical sleep-maintenance v64 identity", async () => {
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v64-sleep-maintenance-historical-identity.json", import.meta.url), "utf8"));
    for (const [name, checksum, changed] of [
      ["copilot-profile-v63-identity.json", "4bc0309b5640d975df87f1e4498c6c1bedd5d258f5b0a49bc228dfc89ec0af14", ["agentProfileVersion", "profileCompatibilitySourceSha256", "runtimeRequestBridgeSourceSha256"]],
      ["copilot-profile-v62-sleep-maintenance-historical-identity.json", "954786af5156031fa2e5366da8d2758ceaf65c6e44ea8b8cc6bf7658db96c012", ["agentProfileVersion", "profileCompatibilitySourceSha256", "runtimeRequestBridgeSourceSha256", "semanticCompletionContractSourceSha256", "semanticContinuationSourceSha256"]],
    ] as const) {
      const bytes = readFileSync(new URL(`../../../test/fixtures/${name}`, import.meta.url));
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(checksum);
      const prior = JSON.parse(bytes.toString("utf8"));
      expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual(changed);
      expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
      const sorted = Object.fromEntries(Object.entries(prior.declaration).sort(([a], [b]) => a.localeCompare(b)));
      expect(`sha256:${createHash("sha256").update(JSON.stringify(sorted)).digest("hex")}`).toBe(prior.commandDigest);
      expect(isSupportedAcpxProfileVersion("copilot", prior.declaration.agentProfileVersion)).toBe(true);
      await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
        agentProfileVersion: prior.declaration.agentProfileVersion, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
    }
  });

  it("preserves profile 78 while binding retained-session waits in profile 79", async () => {
    const bytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v78-identity.json", import.meta.url));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("3bed3d9d0a7fb44500206cea96a8bd7bb9f7f8da53d1497926d4a3744170b5d5");
    const prior = JSON.parse(bytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v79-sleep-maintenance-historical-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "profileCompatibilitySourceSha256", "runtimeRequestBridgeSourceSha256",
    ]);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    expect(isSupportedAcpxProfileVersion("copilot", 78)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 78, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });


  it("preserves published profile 79 while binding retained cleanup in profile 80", async () => {
    const bytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v79-identity.json", import.meta.url));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("95f70ae68b6b0819ca641d16e04ba05c9aa3519a37cef8a2e746e27f9a71bd01");
    const prior = JSON.parse(bytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v80-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "profileCompatibilitySourceSha256", "runtimeRequestBridgeSourceSha256",
    ]);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    expect(isSupportedAcpxProfileVersion("copilot", 79)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 79, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("retains the published profile 75 fixture while advancing the event contract", async () => {
    const bytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v75-identity.json", import.meta.url));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("969924c07cfed13ae33a6ec8ad708c166160d6a7bf93a8460e10cb8f265b2be9");
    expect(isSupportedAcpxProfileVersion("copilot", 75)).toBe(true);
    const prior = JSON.parse(bytes.toString("utf8"));
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 75, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves v70 while binding historical Grok recovery decoding in v71", async () => {
    const bytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v70-identity.json", import.meta.url));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("6707dffc1b096fca39278c6d2cae9926faac7a176df97eb0afa6f27e00443ddd");
    const prior = JSON.parse(bytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v71-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort())
      .toEqual(["agentProfileVersion", "profileCompatibilitySourceSha256"]);
    expect(isSupportedAcpxProfileVersion("copilot", 70)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 70, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves v69 while binding closed startup diagnostics in v70", async () => {
    const bytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v69-identity.json", import.meta.url));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("08fcdc1665dce52411b118c8e6d7741277550631e8b81492357523cfe25c5f27");
    const prior = JSON.parse(bytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v70-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "admissionDiagnosticsSourceSha256", "agentProfileVersion", "grokAdmissionSourceSha256",
      "profileCompatibilitySourceSha256", "runtimeHostSourceSha256", "sidecarErrorSourceSha256",
    ]);
    expect(current.declaration).toMatchObject({
      admissionDiagnosticsSourceSha256: "df8f1aa4f2d1bc63b2635bdd09cb8165c8b7681ddcc2618435c7c08ca90475af",
      grokAdmissionSourceSha256: "f1e46cf2e1e36b7704bd797b678e3db8db2003f97bdb9d827cfa3d7662698777",
    });
    expect(isSupportedAcpxProfileVersion("copilot", 69)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 69, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves published and candidate history while binding native Grok admission in v69", async () => {
    const published = readFileSync(new URL("../../../test/fixtures/copilot-profile-v68-identity.json", import.meta.url));
    const candidate = readFileSync(new URL("../../../test/fixtures/copilot-profile-v67-grok-native-effort-candidate-historical-identity.json", import.meta.url));
    expect(createHash("sha256").update(published).digest("hex")).toBe("0d3b94f8ebb912c5a40855d1e8be61d7cad19d81ff161714112d2921c13dd2ee");
    expect(createHash("sha256").update(candidate).digest("hex")).toBe("bb9fe45f6db08cfd97a58a295d6d7162d660b69967ef99e86617320e3d5af2d6");
    const prior = JSON.parse(published.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v69-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "profileCompatibilitySourceSha256", "runtimeAdapterSourceSha256",
    ]);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    for (const history of [prior, JSON.parse(candidate.toString("utf8"))]) {
      expect(isSupportedAcpxProfileVersion("copilot", history.declaration.agentProfileVersion)).toBe(true);
      await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
        agentProfileVersion: history.declaration.agentProfileVersion, commandDigest: history.commandDigest })).rejects.toThrow("exact pinned");
    }
  });

  it("preserves both lineages while binding the merged implementation in v68", async () => {
    const published = readFileSync(new URL("../../../test/fixtures/copilot-profile-v66-identity.json", import.meta.url));
    const candidate = readFileSync(new URL("../../../test/fixtures/copilot-profile-v67-identity.json", import.meta.url));
    expect(createHash("sha256").update(published).digest("hex")).toBe("c7b0132dabaf4321479b7b67dbad25325afaa359fea09e126ef1163236e315af");
    expect(createHash("sha256").update(candidate).digest("hex")).toBe("b5ea2d2f9c5899a5d31d82b861f6c178a89122ff5265e4065e0f6351abdd584a");
    const prior = JSON.parse(published.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v68-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "profileCompatibilitySourceSha256", "providerLaunchSourceSha256", "runtimeRequestBridgeSourceSha256",
    ]);
    for (const history of [prior, JSON.parse(candidate.toString("utf8"))]) {
      expect(isSupportedAcpxProfileVersion("copilot", history.declaration.agentProfileVersion)).toBe(true);
      await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
        agentProfileVersion: history.declaration.agentProfileVersion, commandDigest: history.commandDigest })).rejects.toThrow("exact pinned");
    }
  });

  it("preserves published v65 while binding hot-upgrade adoption in v67", async () => {
    const bytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v65-identity.json", import.meta.url));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("b2bec8652512ad9e5e00b033efb8a06f3011c58cdb1cfd17760529aca31243ef");
    const prior = JSON.parse(bytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v67-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "profileCompatibilitySourceSha256", "providerLaunchSourceSha256", "runtimeRequestBridgeSourceSha256",
    ]);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    expect(isSupportedAcpxProfileVersion("copilot", 65)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 65, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("retains candidate v66 identity when completion recovery changes in v67", async () => {
    const bytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v66-hot-upgrade-candidate-historical-identity.json", import.meta.url));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("f47d6894407521fd958b449d0628f61ad8eccc111098941e3105acdbbcc0a931");
    const prior = JSON.parse(bytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v67-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "profileCompatibilitySourceSha256", "runtimeRequestBridgeSourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 66)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 66, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("retains the hot-upgrade v59 development identity without replacing published history", async () => {
    const bytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v59-hot-upgrade-candidate-historical-identity.json", import.meta.url));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("bae4d5f915b8b18be7f97d78b8f674e6370c20a251b66f80b7e2f0a2bb8041de");
    const prior = JSON.parse(bytes.toString("utf8"));
    const sorted = Object.fromEntries(Object.entries(prior.declaration).sort(([a], [b]) => a.localeCompare(b)));
    expect(`sha256:${createHash("sha256").update(JSON.stringify(sorted)).digest("hex")}`).toBe(prior.commandDigest);
    expect(isSupportedAcpxProfileVersion("copilot", 59)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 59, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("retains v65 history while binding the shared native Grok effort transport in v66", async () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v65-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v66-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "harnessSessionContractSourceSha256", "nativeBackendSourceSha256", "nativeExecutionSourceSha256",
      "nativeInstructionsSourceSha256", "profileCompatibilitySourceSha256", "providerLaunchSourceSha256", "runtimeAdapterSourceSha256",
      "runtimeHostSourceSha256", "runtimeRequestBridgeSourceSha256", "runtimeSandboxSourceSha256", "semanticDirectDriverSourceSha256", "semanticSchemaBundleSourceSha256",
      "semanticSidecarProtocolSourceSha256", "semanticSidecarSourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 65)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 65, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves published v64 while binding exhausted reconnect cancellation in v65", async () => {
    const priorBytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v64-identity.json", import.meta.url));
    expect(createHash("sha256").update(priorBytes).digest("hex")).toBe("eaee8fe9d1ce6dd431d1124de5257d46d5b27fa97a1c18cb963bdd94fbe8d587");
    const prior = JSON.parse(priorBytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v65-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "profileCompatibilitySourceSha256", "runtimeRequestBridgeSourceSha256",
    ]);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    expect(isSupportedAcpxProfileVersion("copilot", 64)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 64, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves the published startup cancellation candidate as historical v63 evidence", async () => {
    const bytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v63-reconnect-candidate-historical-identity.json", import.meta.url));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("861918f995199bb9142d0ffe5be4ece50e819ff667a5ad99639eb66d02667178");
    const candidate = JSON.parse(bytes.toString("utf8"));
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v62-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(candidate.declaration).filter(key => candidate.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "profileCompatibilitySourceSha256", "runtimeRequestBridgeSourceSha256",
    ]);
    const sorted = Object.fromEntries(Object.entries(candidate.declaration).sort(([a], [b]) => a.localeCompare(b)));
    expect(`sha256:${createHash("sha256").update(JSON.stringify(sorted)).digest("hex")}`).toBe(candidate.commandDigest);
    expect(isSupportedAcpxProfileVersion("copilot", 63)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 63, commandDigest: candidate.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves published v63 while binding delegated connection guidance in v64", async () => {
    const priorBytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v63-identity.json", import.meta.url));
    expect(createHash("sha256").update(priorBytes).digest("hex")).toBe("4bc0309b5640d975df87f1e4498c6c1bedd5d258f5b0a49bc228dfc89ec0af14");
    const prior = JSON.parse(priorBytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v64-identity.json", import.meta.url), "utf8"));
    expect(prior.commandDigest).toBe("sha256:d43e9f45cbbcbd419fe4b18241f4b255b011e086da1eb9248ca128883989b4a3");
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "nativeRuntimePromptsSourceSha256", "profileCompatibilitySourceSha256",
    ]);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    expect(isSupportedAcpxProfileVersion("copilot", 63)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 63, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves both published v62 identities while binding their merged source in v63", async () => {
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v63-identity.json", import.meta.url), "utf8"));
    for (const [name, checksum, changed] of [
      ["copilot-profile-v62-identity.json", "0ab0b612cf38997df6cec9a3899d8ff583148c07c4ee07daa258e06b8d673424", ["agentProfileVersion", "profileCompatibilitySourceSha256", "semanticCompletionContractSourceSha256", "semanticContinuationSourceSha256"]],
      ["copilot-profile-v62-candidate-historical-identity.json", "f071b9a74b2ed89227a17a55d6e804a398ee37dc77b566d3fe56a123c2774998", ["agentProfileVersion", "profileCompatibilitySourceSha256", "runtimeRequestBridgeSourceSha256"]],
    ] as const) {
      const bytes = readFileSync(new URL(`../../../test/fixtures/${name}`, import.meta.url));
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(checksum);
      const prior = JSON.parse(bytes.toString("utf8"));
      expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual(changed);
      expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
      const sorted = Object.fromEntries(Object.entries(prior.declaration).sort(([a], [b]) => a.localeCompare(b)));
      expect(`sha256:${createHash("sha256").update(JSON.stringify(sorted)).digest("hex")}`).toBe(prior.commandDigest);
      expect(isSupportedAcpxProfileVersion("copilot", 62)).toBe(true);
      await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
        agentProfileVersion: 62, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
    }
  });

  it("preserves v61 while binding uncertain process checks and controller retirement in v62", async () => {
    const priorBytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v61-identity.json", import.meta.url));
    expect(createHash("sha256").update(priorBytes).digest("hex")).toBe("3ef361ea61b9a2f75e4f802dce534a92a12e80835101c04a63412b64332b121c");
    const prior = JSON.parse(priorBytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v62-identity.json", import.meta.url), "utf8"));
    expect(prior.commandDigest).toBe("sha256:0f4f7b760727811a286ebd38d13c52544031badb0bbb2f3ad52b6e139168c2b1");
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "profileCompatibilitySourceSha256", "runtimeRequestBridgeSourceSha256",
    ]);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    expect(isSupportedAcpxProfileVersion("copilot", 61)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 61, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves v60 while binding controller journal retirement in v61", async () => {
    const priorBytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v60-identity.json", import.meta.url));
    expect(createHash("sha256").update(priorBytes).digest("hex")).toBe("4d29b973252fd4d532e26521324a941d88f0020a5bf99061e9935210d70a213f");
    const prior = JSON.parse(priorBytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v61-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "profileCompatibilitySourceSha256", "runtimeRequestBridgeSourceSha256",
    ]);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    expect(isSupportedAcpxProfileVersion("copilot", 60)).toBe(true);
    expect(current.commandDigest).not.toBe(prior.commandDigest);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 60, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves v59 while binding the Codex-only hosted search restriction in v60", async () => {
    const priorBytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v59-identity.json", import.meta.url));
    expect(createHash("sha256").update(priorBytes).digest("hex")).toBe("af365c97b23cf7f3f0bebedd3abbeb65430182659e6276d4923c07360ae32545");
    const prior = JSON.parse(priorBytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v60-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "nativeBackendSourceSha256", "nativeExecutionSourceSha256", "profileCompatibilitySourceSha256", "providerLaunchSourceSha256", "runtimeRequestBridgeSourceSha256",
    ]);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    expect(isSupportedAcpxProfileVersion("copilot", 59)).toBe(true);
    expect(current.commandDigest).not.toBe(prior.commandDigest);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 59, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves v58 while binding the separate remote process reconnect policy in v59", () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v58-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v59-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "credentialBindingSourceSha256", "nativeInstructionsSourceSha256", "nativeSessionRuntimeSourceSha256", "profileCompatibilitySourceSha256", "runtimeRequestBridgeSourceSha256", "semanticBridgeSourceSha256", "semanticSidecarSourceSha256", "transportContractSourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 58)).toBe(true);
    expect(current.commandDigest).not.toBe(prior.commandDigest);
  });

  it("preserves v57 while binding the shared Pi setup and launch repairs in v58", () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v57-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v58-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "guardedInstallationSourceSha256", "nativeBackendSourceSha256", "profileCompatibilitySourceSha256", "profileInstallationSourceSha256", "providerLaunchSourceSha256", "runtimeHostSourceSha256", "runtimeRequestBridgeSourceSha256", "semanticBridgeSourceSha256", "semanticSidecarSourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 57)).toBe(true);
    expect(current.commandDigest).not.toBe(prior.commandDigest);
  });

  it("preserves v56 while binding the extracted core prompts in v57", () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v56-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v57-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "nativeRuntimeContextSourceSha256", "nativeRuntimePromptsSourceSha256", "profileCompatibilitySourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 56)).toBe(true);
    expect(current.commandDigest).not.toBe(prior.commandDigest);
  });

  it("preserves v55 while binding reusable case workflow guidance in v56", () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v55-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v56-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "nativeRuntimeContextSourceSha256", "profileCompatibilitySourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 55)).toBe(true);
    expect(current.commandDigest).not.toBe(prior.commandDigest);
  });

  it("preserves v54 while binding current workspace continuation revalidation in v55", () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v54-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v55-identity.json", import.meta.url), "utf8"));
    expect(prior.commandDigest).toBe("sha256:2f4e3ef8b4225b34bc1ab262b18f1362941707cd9c0a1e4c8e3f49669432fcae");
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "profileCompatibilitySourceSha256", "runtimeRequestBridgeSourceSha256",
      "semanticCompletionContractSourceSha256", "semanticContinuationSourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 54)).toBe(true);
    expect(current.commandDigest).not.toBe(prior.commandDigest);
  });

  it("preserves v53 while binding repository setup completion guidance in v54", () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v53-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v54-identity.json", import.meta.url), "utf8"));
    expect(prior.commandDigest).toBe("sha256:b486fbc7e69cfb103ed72d4692040fb26d9f56949cdef5aa27d75a704fa64b32");
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "profileCompatibilitySourceSha256", "semanticCompletionContractSourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 53)).toBe(true);
    expect(current.commandDigest).not.toBe(prior.commandDigest);
  });

  it("preserves v52 while binding the workspace continuation source in v53", () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v52-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v53-identity.json", import.meta.url), "utf8"));
    expect(prior.commandDigest).toBe("sha256:d0c7530debbc9061b098689f97468828d3a6496f6125d7accf2630ecccaf9a65");
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "profileCompatibilitySourceSha256", "semanticContinuationSourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 52)).toBe(true);
    expect(current.commandDigest).not.toBe(prior.commandDigest);
  });

  it("preserves v51 when the setup transport contract changes", () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v51-identity.json", import.meta.url), "utf8"));
    expect(prior.commandDigest).toBe("sha256:e92b3308afd831846e977510067c80a68d3cf43a998fecb40dd00aa66913a93e");
    expect(isSupportedAcpxProfileVersion("copilot", 51)).toBe(true);
    expect(QUALIFIED_ACPX_PROFILES.copilot.commandDigest).not.toBe(prior.commandDigest);
  });

  it("preserves v49 while binding the extracted provider launch builder", () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v49-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v50-identity.json", import.meta.url), "utf8"));
    expect(prior.commandDigest).toBe("sha256:6d565bd682f2c11c99920196dc5f1a5b7bf9a2798c74682f788d713c8832db9d");
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "profileCompatibilitySourceSha256", "providerLaunchSourceSha256", "runtimeRequestBridgeSourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 49)).toBe(true);
  });

  it("preserves qualified v48 while binding completion-proposal recovery in v49", async () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v48-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v49-identity.json", import.meta.url), "utf8"));
    expect(prior.commandDigest).toBe("sha256:fec1b73d5a9712d23ed63b38d93020a1f0364e0a6325d2673b33b2cae67c3920");
    const sortedPrior = Object.fromEntries(Object.entries(prior.declaration).sort(([a], [b]) => a.localeCompare(b)));
    expect(`sha256:${createHash("sha256").update(JSON.stringify(sortedPrior)).digest("hex")}`).toBe(prior.commandDigest);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "nativeSessionRuntimeSourceSha256", "profileCompatibilitySourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 48)).toBe(true);
    vi.mocked(verifyNativeAcpxInstallation).mockClear();
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 48, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
    expect(verifyNativeAcpxInstallation).not.toHaveBeenCalled();
  });

  it("preserves qualified v47 while binding the additive case contracts in v48", async () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v47-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v48-identity.json", import.meta.url), "utf8"));
    expect(prior.commandDigest).toBe("sha256:80eeb68f463a7a86a5e31b33833c084e98578d765f915edf68f2563c873f0417");
    const sortedPrior = Object.fromEntries(Object.entries(prior.declaration).sort(([a], [b]) => a.localeCompare(b)));
    expect(`sha256:${createHash("sha256").update(JSON.stringify(sortedPrior)).digest("hex")}`).toBe(prior.commandDigest);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "nativeRuntimeContextSourceSha256", "profileCompatibilitySourceSha256",
      "semanticCompletionContractSourceSha256", "semanticSchemaBundleSourceSha256", "semanticValidatorsSourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 47)).toBe(true);
    vi.mocked(verifyNativeAcpxInstallation).mockClear();
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 47, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
    expect(verifyNativeAcpxInstallation).not.toHaveBeenCalled();
  });

  it("preserves v12 history and changes only the version and four shared source bindings", () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v12-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v13-identity.json", import.meta.url), "utf8"));
    const changed = Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort();
    expect(changed).toEqual(["agentProfileVersion", "semanticDirectDriverSourceSha256", "semanticSchemaBundleSourceSha256", "semanticSidecarProtocolSourceSha256", "semanticSidecarSourceSha256"]);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    expect(prior.declaration.agentProfileVersion).toBe(12);
    expect(current.declaration.agentProfileVersion).toBe(13);
    const sortedPrior = Object.fromEntries(Object.entries(prior.declaration).sort(([a], [b]) => a.localeCompare(b)));
    expect(`sha256:${createHash("sha256").update(JSON.stringify(sortedPrior)).digest("hex")}`).toBe(prior.commandDigest);
    expect(current.commandDigest).not.toBe(prior.commandDigest);
  });

  it("preserves v13 history while binding the shared live request snapshot", () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v13-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v14-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual(["agentProfileVersion", "semanticSidecarSourceSha256"]);
  });

  it("preserves v14 history while binding the corrected outbound ACPX delivery", () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v14-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v15-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual(["acpxPatchSha256", "agentProfileVersion"]);
  });

  it("preserves v17 history while binding the shared Grok descriptor schema", () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v17-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v18-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual(["agentProfileVersion", "semanticSchemaBundleSourceSha256"]);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    expect(current.commandDigest).not.toBe(prior.commandDigest);
  });

  it("preserves the historical Muse v18 declaration without granting current launch", async () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v17-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v18-muse-historical-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "semanticSchemaBundleSourceSha256", "semanticValidatorsSourceSha256",
    ]);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    expect(prior.declaration.agentProfileVersion).toBe(17);
    const sortedPrior = Object.fromEntries(Object.entries(prior.declaration).sort(([a], [b]) => a.localeCompare(b)));
    expect(`sha256:${createHash("sha256").update(JSON.stringify(sortedPrior)).digest("hex")}`).toBe(prior.commandDigest);
    expect(current.commandDigest).not.toBe(prior.commandDigest);
    vi.mocked(verifyNativeAcpxInstallation).mockClear();
    for (const override of [
      { commandDigest: prior.commandDigest },
      { agentProfileVersion: prior.declaration.agentProfileVersion },
      { commandDigest: prior.commandDigest, agentProfileVersion: prior.declaration.agentProfileVersion },
    ]) {
      await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot, ...override })).rejects.toThrow("exact pinned");
    }
    expect(verifyNativeAcpxInstallation).not.toHaveBeenCalled();
  });

  it("preserves the historical combined external-provider v19 declaration without granting current launch", async () => {
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v19-muse-historical-identity.json", import.meta.url), "utf8"));
    expect(current.declaration.agentProfileVersion).toBe(19);
    expect(isSupportedAcpxProfileVersion("copilot", 18)).toBe(true);
    vi.mocked(verifyNativeAcpxInstallation).mockClear();
    for (const [name, changed] of [
      ["copilot-profile-v18-identity.json", ["agentProfileVersion", "semanticSchemaBundleSourceSha256", "semanticValidatorsSourceSha256"]],
      ["copilot-profile-v18-muse-historical-identity.json", ["agentProfileVersion", "semanticSchemaBundleSourceSha256"]],
    ] as const) {
      const prior = JSON.parse(readFileSync(new URL(`../../../test/fixtures/${name}`, import.meta.url), "utf8"));
      expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual(changed);
      expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
      expect(current.commandDigest).not.toBe(prior.commandDigest);
      for (const override of [
        { commandDigest: prior.commandDigest },
        { agentProfileVersion: prior.declaration.agentProfileVersion },
        { commandDigest: prior.commandDigest, agentProfileVersion: prior.declaration.agentProfileVersion },
      ]) {
        await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot, ...override })).rejects.toThrow("exact pinned");
      }
    }
    expect(verifyNativeAcpxInstallation).not.toHaveBeenCalled();
  });

  it("preserves v18 history while binding the credential update protocol sources", () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v18-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v19-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort())
      .toEqual(["agentProfileVersion", "semanticSchemaBundleSourceSha256", "semanticValidationSourceSha256", "semanticValidatorsSourceSha256"]);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    expect(current.commandDigest).not.toBe(prior.commandDigest);
  });
  it("binds both immutable v19 histories in a new combined v20 declaration", async () => {
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v20-identity.json", import.meta.url), "utf8"));
    expect(current.declaration.agentProfileVersion).toBe(20);
    expect(isSupportedAcpxProfileVersion("copilot", 19)).toBe(true);
    vi.mocked(verifyNativeAcpxInstallation).mockClear();
    for (const [name, changed] of [
      ["copilot-profile-v19-identity.json", ["agentProfileVersion", "semanticSchemaBundleSourceSha256", "semanticValidatorsSourceSha256"]],
      ["copilot-profile-v19-muse-historical-identity.json", ["agentProfileVersion", "semanticSchemaBundleSourceSha256", "semanticValidationSourceSha256", "semanticValidatorsSourceSha256"]],
    ] as const) {
      const prior = JSON.parse(readFileSync(new URL(`../../../test/fixtures/${name}`, import.meta.url), "utf8"));
      expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual(changed);
      expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
      const sortedPrior = Object.fromEntries(Object.entries(prior.declaration).sort(([a], [b]) => a.localeCompare(b)));
      expect(`sha256:${createHash("sha256").update(JSON.stringify(sortedPrior)).digest("hex")}`).toBe(prior.commandDigest);
      expect(current.commandDigest).not.toBe(prior.commandDigest);
      for (const override of [
        { commandDigest: prior.commandDigest },
        { agentProfileVersion: prior.declaration.agentProfileVersion },
        { commandDigest: prior.commandDigest, agentProfileVersion: prior.declaration.agentProfileVersion },
      ]) {
        await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot, ...override })).rejects.toThrow("exact pinned");
      }
    }
    expect(verifyNativeAcpxInstallation).not.toHaveBeenCalled();
  });

  it("preserves v20 history while binding the controller-owned monitor continuation", async () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v20-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v21-mainline-monitor-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "semanticCompletionContractSourceSha256", "semanticContinuationSourceSha256", "semanticDirectDriverSourceSha256", "semanticSidecarSourceSha256",
    ]);
    expect(Object.keys(current.declaration).filter(key => !Object.hasOwn(prior.declaration, key))).toEqual(["semanticContinuationSourceSha256"]);
    expect(Object.keys(prior.declaration).every(key => Object.hasOwn(current.declaration, key))).toBe(true);
    expect(isSupportedAcpxProfileVersion("copilot", 20)).toBe(true);
    const sorted = Object.fromEntries(Object.entries(prior.declaration).sort(([a], [b]) => a.localeCompare(b)));
    expect(`sha256:${createHash("sha256").update(JSON.stringify(sorted)).digest("hex")}`).toBe(prior.commandDigest);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 20, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves v22 history while binding the Claude-only preload metadata branch", async () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-mainline-v22-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-mainline-v23-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort())
      .toEqual(["agentProfileVersion", "semanticBridgeSourceSha256"]);
    expect(Object.keys(current.declaration).sort()).toEqual(Object.keys(prior.declaration).sort());
    expect(isSupportedAcpxProfileVersion("copilot", 22)).toBe(true);
    const sorted = Object.fromEntries(Object.entries(prior.declaration).sort(([a], [b]) => a.localeCompare(b)));
    expect(`sha256:${createHash("sha256").update(JSON.stringify(sorted)).digest("hex")}`).toBe(prior.commandDigest);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
      agentProfileVersion: 22, commandDigest: prior.commandDigest })).rejects.toThrow("exact pinned");
  });

  it("preserves v23 history while binding shared observability diagnostic redaction", () => {
    const prior = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-mainline-v23-identity.json", import.meta.url), "utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-mainline-v24-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "semanticSidecarSourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 23)).toBe(true);
    expect(current.commandDigest).not.toBe(prior.commandDigest);
  });

  it("preserves v85 while binding runtime activity delivery in v86", () => {
    const priorBytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v85-identity.json", import.meta.url));
    expect(createHash("sha256").update(priorBytes).digest("hex")).toBe("00295beac362f53c7e6963f94daae93eca5f6223c235c26f42f2cea45ac68aa9");
    const prior = JSON.parse(priorBytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v86-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "nativeSessionRuntimeSourceSha256", "profileCompatibilitySourceSha256", "runtimeRequestBridgeSourceSha256", "runtimeRequestFacadeSourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 85)).toBe(true);
  });

  it("preserves v86 while binding activity attachment settlement in v87", () => {
    const priorBytes = readFileSync(new URL("../../../test/fixtures/copilot-profile-v86-identity.json", import.meta.url));
    expect(createHash("sha256").update(priorBytes).digest("hex")).toBe("5a6aed6945a0d006f0b6ace4ceafb6303f6f2f064dc4bce7048b693b6f0c319c");
    const prior = JSON.parse(priorBytes.toString("utf8"));
    const current = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-profile-v87-identity.json", import.meta.url), "utf8"));
    expect(Object.keys(current.declaration).filter(key => current.declaration[key] !== prior.declaration[key]).sort()).toEqual([
      "agentProfileVersion", "harnessSessionSourceSha256", "profileCompatibilitySourceSha256", "runtimeRequestFacadeSourceSha256",
    ]);
    expect(isSupportedAcpxProfileVersion("copilot", 86)).toBe(true);
  });

  it("pins the unchanged executable plus complete patched distribution on every target platform", () => {
    const fixture = JSON.parse(readFileSync(new URL("../../../test/fixtures/copilot-message-identity-distributions-1.0.88.json", import.meta.url), "utf8"));
    const script = readFileSync(new URL("../../../scripts/materialize-copilot-binary.mjs", import.meta.url), "utf8");
    const records = [...script.matchAll(/"(darwin-arm64|darwin-x64|linux-x64)": Object\.freeze\(\{ packageName: "[^"]+", executableDigest: "([a-f0-9]+)", size: (\d+)/g)];
    expect(records).toHaveLength(3);
    for (const [, platform, sha256, size] of records) {
      const platformFixture = fixture.platforms[platform!];
      expect(platformFixture.executableSha256).toBe(sha256);
      expect(platformFixture.entries).toContainEqual({ path: "copilot", sha256, size: Number(size), executable: true });
      expect(platformFixture.entries.find((entry: { path: string }) => entry.path === "distribution/app.js").sha256).toBe(fixture.patchedAppSha256);
      expect(platformFixture.entries.some((entry: { path: string }) => entry.path === `distribution/prebuilds/${platform}/runtime.node`)).toBe(true);
      const digest = createHash("sha256").update(JSON.stringify(platformFixture.entries)).digest("hex");
      expect(platformFixture.closureSha256).toBe(digest);
      expect(COPILOT_CLOSURE_SHA256[platform as keyof typeof COPILOT_CLOSURE_SHA256]).toBe(digest);
    }
  });
  it("ignores ambient executable selection and supplies only pinned native launch inputs", () => withCopilotTestPlatform("x64", async () => {
    const openCommand = vi.fn();
    vi.mocked(verifyNativeAcpxInstallation).mockResolvedValueOnce({ commandDigest: "sha256:closure", agentServerPackageJsonPath: "/verified/closure.json", agentRuntimePackageJsonPath: null, openCommand });
    const before = process.env.COPILOT_PATH;
    process.env.COPILOT_PATH = "/untrusted/copilot";
    try {
      const result = await verifyCopilotInstallation(QUALIFIED_ACPX_PROFILES.copilot);
      const root = fileURLToPath(new URL(`../../../provider-assets/copilot/${process.platform}-${process.arch}`, import.meta.url));
      expect(verifyNativeAcpxInstallation).toHaveBeenCalledWith({
        distributionRoot: root, manifestPath: `${root}/.fructa-copilot-closure.json`,
        expectedClosureSha256: COPILOT_CLOSURE_SHA256[`${process.platform}-${process.arch}` as keyof typeof COPILOT_CLOSURE_SHA256],
        executable: "copilot", fixedArguments: COPILOT_LAUNCH_ARGUMENTS, isolatedCacheEnvironmentName: "COPILOT_PKG_CACHE_HOME",
        copilotDistributionDirectory: "distribution", storeFamily: "copilot",
      });
      expect(result.commandDigest).toBe(QUALIFIED_ACPX_PROFILES.copilot.commandDigest);
      expect(result.openCommand).toBe(openCommand);
    } finally { if (before === undefined) delete process.env.COPILOT_PATH; else process.env.COPILOT_PATH = before; }
  }));
  it("rejects an unpinned linux-arm64 distribution before native file access", () => withCopilotTestPlatform("arm64", async () => {
    vi.mocked(verifyNativeAcpxInstallation).mockClear();
    await expect(verifyCopilotInstallation(QUALIFIED_ACPX_PROFILES.copilot)).rejects.toThrow(/^Copilot native distribution is not pinned for linux-arm64$/);
    expect(verifyNativeAcpxInstallation).not.toHaveBeenCalled();
  }));
  it("rejects changed profile identities before native file access", async () => {
    vi.mocked(verifyNativeAcpxInstallation).mockClear();
    for (const override of [{ agentServerVersion: "latest" }, { commandDigest: "sha256:untrusted" }, { commandDigest: "sha256:e4383c48ad21898dfe38609fdc8c0fa9a76dfcb8582a64b5415f107846904aa9" }, { agent: "cursor" }, { agentProfileVersion: 1 }, { agentProfileVersion: 2 }, { agentProfileVersion: 3 }, { agentProfileVersion: 4 }, { agentProfileVersion: 5 }, { agentProfileVersion: 6 }, { agentProfileVersion: 7 }, { agentProfileVersion: 8 }, { agentProfileVersion: 9 }, { agentProfileVersion: 10 }, { agentProfileVersion: 17 }, { agentProfileVersion: 18 }, { agentProfileVersion: 19 }]) {
      await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot, ...override } as never)).rejects.toThrow("exact pinned");
    }
    expect(verifyNativeAcpxInstallation).not.toHaveBeenCalled();
  });
});
