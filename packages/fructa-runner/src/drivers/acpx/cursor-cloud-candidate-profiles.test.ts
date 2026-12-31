import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { QUALIFIED_ACPX_PROFILES } from "./qualified-profiles.js";
import { verifyCopilotInstallation } from "./copilot-installation.js";
import { isSupportedAcpxProfileVersion } from "./profile-compatibility.js";

const bytes = (name: string) => readFileSync(new URL(`../../../test/fixtures/${name}`, import.meta.url));

describe("published identities after the Cursor Cloud qualification merge", () => {
  it.each([
  [
    "copilot-profile-v72-identity.json",
    "3b7c279dae3df231b3504c60939b4277e0598b6559d08add32fa856237ec6cba"
  ],
  [
    "copilot-profile-v73-identity.json",
    "35cb26abaf097c100831c877f36631ed88e3809a66e7253a84ea49cbba7316de"
  ],
  [
    "copilot-profile-v74-identity.json",
    "957f4b3bd69b4f3004f007884ba60cd36896a8eee442d94fb723d37dbad5e873"
  ],
  [
    "copilot-profile-v81-identity.json",
    "41d62b03e27be4f64ba3d0435e8dd5d1b4605d51cdfd1dc66010aa4ab8fa0419"
  ],
  [
    "grok-profile-v8-identity.json",
    "8e64b1a126b838382e1efd8e20e26ed7e1361032ca98fa96a1e7d5d3bb6074f1"
  ],
  [
    "grok-profile-v12-identity.json",
    "09d627dc7cb83e01082b244c5f52e4ea77dfc50dd749c8e4111f9865a5cf0bb3"
  ]
] as const)("keeps published %s byte-identical", (name, checksum) => {
    expect(createHash("sha256").update(bytes(name)).digest("hex")).toBe(checksum);
  });
});

describe("branch-only Cursor Cloud identities from 157d4119db48eff9de040d3951755e58dcbd1f0a", () => {
  it.each([
  [
    "copilot-profile-v72-cursor-cloud-candidate-historical-identity.json",
    "9615439f76749db2fbde9d296514bdbb84ac6481428a4cd0cd0d5f07ec0219a9"
  ],
  [
    "copilot-profile-v73-cursor-cloud-candidate-historical-identity.json",
    "b5fa38e1b398bdd86c912b4d2fcb59de12f7124d86a466cecd31a7b2e410e6d9"
  ],
  [
    "copilot-profile-v74-cursor-cloud-candidate-historical-identity.json",
    "a7d6f93bac06fcc4cf5881bfcb2d0d2e0b5710e6ec3f405b3de3091241afe337"
  ],
  [
    "grok-profile-v8-cursor-cloud-candidate-historical-identity.json",
    "96885700a81f0b4880192a4513df0750bb88c1149dc0d908ed650cdd666e62e7"
  ]
] as const)("retains %s as qualification history", async (name, checksum) => {
    const retained = bytes(name);
    expect(createHash("sha256").update(retained).digest("hex")).toBe(checksum);
    const identity = JSON.parse(retained.toString("utf8"));
    const agent = name.startsWith("copilot") ? "copilot" : "grok";
    expect(isSupportedAcpxProfileVersion(agent, identity.declaration.agentProfileVersion)).toBe(true);
    expect(identity.commandDigest).not.toBe(QUALIFIED_ACPX_PROFILES[agent].commandDigest);
    if (agent === "copilot") {
      const sorted = Object.fromEntries(Object.entries(identity.declaration).sort(([a], [b]) => a.localeCompare(b)));
      expect(`sha256:${createHash("sha256").update(JSON.stringify(sorted)).digest("hex")}`).toBe(identity.commandDigest);
      await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
        agentProfileVersion: identity.declaration.agentProfileVersion, commandDigest: identity.commandDigest })).rejects.toThrow("exact pinned");
    }
  });
});


describe("retained Cursor Cloud core profile before semantic planning", () => {
  it("keeps version 82 byte-identical and decodable without admitting its old launch identity", async () => {
    const retained = bytes("copilot-profile-v82-cursor-cloud-candidate-historical-identity.json");
    expect(createHash("sha256").update(retained).digest("hex")).toBe("6ea79f7951a08075d60152f1e85489a3a3d574900d550812b7c1d46ef496b22a");
    const identity = JSON.parse(retained.toString("utf8"));
    expect(isSupportedAcpxProfileVersion("copilot", 82)).toBe(true);
    expect(identity.commandDigest).not.toBe(QUALIFIED_ACPX_PROFILES.copilot.commandDigest);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot, agentProfileVersion: 82, commandDigest: identity.commandDigest })).rejects.toThrow("exact pinned");
  });
});


describe("published identities from pinned master 54cc522e864291564bc37ddc6004bfa558c02644", () => {
  it.each([
  [
    "copilot-profile-v82-identity.json",
    "43731445b74387607b908440f880aaafdb04d104a45a6370d53973240f084fd3"
  ],
  [
    "copilot-profile-v83-identity.json",
    "e09b37c7addc2a05d13993ef28c44cf9ef0e6d57919fcdbc435a8489bfc2a34c"
  ],
  [
    "copilot-profile-v84-identity.json",
    "f2a64b5f4327b9764607809bae932b2337af140f5a142371b202e19167485170"
  ],
  [
    "grok-profile-v13-identity.json",
    "7497fadc20e799a20aadc8bc836f3bc42abc604382f0d46214193ef1d6781677"
  ]
] as const)("preserves published %s byte-identical", (name, checksum) => {
    expect(createHash("sha256").update(bytes(name)).digest("hex")).toBe(checksum);
  });
});

describe("qualified branch-only identities from 0d968b005be9063b8c3806ecef5f75239dc5ce5b", () => {
  it.each([
  [
    "copilot-profile-v82-cursor-cloud-candidate-historical-identity.json",
    "6ea79f7951a08075d60152f1e85489a3a3d574900d550812b7c1d46ef496b22a"
  ],
  [
    "copilot-profile-v83-cursor-cloud-candidate-historical-identity.json",
    "c017a8f3a36e6f717884d860571322a5e219d5459057319fd17ddbab1879309c"
  ],
  [
    "grok-profile-v13-cursor-cloud-candidate-historical-identity.json",
    "2cedc8140e9fc3e8268eb9fba01129730e2bdaf883b7618b6c2386c66716c18f"
  ]
] as const)("retains %s as read-only qualification history", async (name, checksum) => {
    const retained = bytes(name);
    expect(createHash("sha256").update(retained).digest("hex")).toBe(checksum);
    const identity = JSON.parse(retained.toString("utf8"));
    const agent = name.startsWith("copilot") ? "copilot" : "grok";
    expect(isSupportedAcpxProfileVersion(agent, identity.declaration.agentProfileVersion)).toBe(true);
    expect(identity.commandDigest).not.toBe(QUALIFIED_ACPX_PROFILES[agent].commandDigest);
    if (agent === "copilot") {
      await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot,
        agentProfileVersion: identity.declaration.agentProfileVersion, commandDigest: identity.commandDigest })).rejects.toThrow("exact pinned");
    }
  });
});


describe("published Core041 profile history", () => {
  it("retains v85 bytes without admitting its stale shared bridge", async () => {
    const retained = bytes("copilot-profile-v85-cursor-cloud-qualification-historical-identity.json");
    expect(createHash("sha256").update(retained).digest("hex")).toBe("23a9f796e96249e21365bf91e1e40d649c06fdaaa1a0c1786c9089655f48385c");
    const identity = JSON.parse(retained.toString("utf8"));
    expect(isSupportedAcpxProfileVersion("copilot", 85)).toBe(true);
    await expect(verifyCopilotInstallation({ ...QUALIFIED_ACPX_PROFILES.copilot, agentProfileVersion: 85, commandDigest: identity.commandDigest })).rejects.toThrow("exact pinned");
  });
});
