// Generated from acpx-profiles.json, cursor-distributions.json and antigravity-distributions.json. Do not edit.
export const QUALIFIED_ACPX_VERSION = "0.22.0" as const;
export const ACPX_DRIVER_KIND = "acpx_runtime" as const;
export const ACPX_DRIVER_PROTOCOL_VERSION = 1 as const;

export const QUALIFIED_ACPX_PROFILE_DATA = {
  "antigravity": {
    "driverKind": "acpx_runtime",
    "protocolVersion": 1,
    "acpxVersion": "0.22.0",
    "agent": "antigravity",
    "agentProfileVersion": 3,
    "agentServerPackage": "native:antigravity-cli",
    "agentServerVersion": "1.5.19",
    "agentRuntimePackage": null,
    "agentRuntimeVersion": null,
    "commandDigest": "sha256:ba5115ceebfe5bd6de41c64abf625ff13589ddd46b102d0ff4f10cfb9aacce29",
    "permissionPolicy": "interactive"
  },
  "grok": {
    "driverKind": "acpx_runtime",
    "protocolVersion": 1,
    "acpxVersion": "0.22.0",
    "agent": "grok",
    "agentProfileVersion": 20,
    "agentServerPackage": "builtin:grok-acp",
    "agentServerVersion": "1",
    "agentRuntimePackage": "native:grok",
    "agentRuntimeVersion": "1.0.13",
    "commandDigest": "sha256:23415061c53160e5ca95dc9c4917cf27054fae682f790dbbc1e107786cb6ff39",
    "permissionPolicy": "interactive"
  },
  "pi": {
    "driverKind": "acpx_runtime",
    "protocolVersion": 1,
    "acpxVersion": "0.22.0",
    "agent": "pi",
    "agentProfileVersion": 37,
    "agentServerPackage": "pi-acp",
    "agentServerVersion": "0.0.33",
    "agentRuntimePackage": "@earendil-works/pi-coding-agent",
    "agentRuntimeVersion": "1.7.0",
    "commandDigest": "sha256:c68f16a17f099f7e8e66234bc5d23895415e52d380a81b3ee32198a36d98b403",
    "permissionPolicy": "interactive"
  },
  "cursor": {
    "driverKind": "acpx_runtime",
    "protocolVersion": 1,
    "acpxVersion": "0.22.0",
    "agent": "cursor",
    "agentProfileVersion": 17,
    "agentServerPackage": "cursor-agent",
    "agentServerVersion": "2026.09.26-dd393fe",
    "agentRuntimePackage": null,
    "agentRuntimeVersion": null,
    "commandDigest": "sha256:5bc2aad965c36483edadebc4a1ec73c5ad80efade0f73d3f46049fee70fc250d",
    "permissionPolicy": "interactive"
  },
  "copilot": {
    "driverKind": "acpx_runtime",
    "protocolVersion": 1,
    "acpxVersion": "0.22.0",
    "agent": "copilot",
    "agentProfileVersion": 92,
    "agentServerPackage": "@github/copilot",
    "agentServerVersion": "1.0.88",
    "agentRuntimePackage": null,
    "agentRuntimeVersion": null,
    "commandDigest": "sha256:11572ca5349526d90bd3b67872d1a073b3770f44898980dfa521a13147d8f53f",
    "permissionPolicy": "interactive"
  },
  "claude": {
    "driverKind": "acpx_runtime",
    "protocolVersion": 1,
    "acpxVersion": "0.22.0",
    "agent": "claude",
    "agentProfileVersion": 1,
    "agentServerPackage": "@agentclientprotocol/claude-agent-acp",
    "agentServerVersion": "0.73.0",
    "agentRuntimePackage": "@anthropic-ai/claude-agent-sdk",
    "agentRuntimeVersion": "0.3.354",
    "commandDigest": "sha256:9d73d1f0f121fb96cc8badb28c22d5bff02d8582eb2e40360a81c189e1b9422a",
    "permissionPolicy": "interactive"
  },
  "codex": {
    "driverKind": "acpx_runtime",
    "protocolVersion": 1,
    "acpxVersion": "0.22.0",
    "agent": "codex",
    "agentProfileVersion": 1,
    "agentServerPackage": "@agentclientprotocol/codex-acp",
    "agentServerVersion": "1.6.2",
    "agentRuntimePackage": "@openai/codex",
    "agentRuntimeVersion": "0.177.4",
    "commandDigest": "sha256:407caf5f775c89916a122c655147d56355774a3dde763153fef89db611390a72",
    "permissionPolicy": "interactive"
  },
  "kimi": {
    "driverKind": "acpx_runtime",
    "protocolVersion": 1,
    "acpxVersion": "0.22.0",
    "agent": "kimi",
    "agentProfileVersion": 17,
    "agentServerPackage": "@moonshot-ai/kimi-code",
    "agentServerVersion": "2.3.3",
    "agentRuntimePackage": null,
    "agentRuntimeVersion": null,
    "commandDigest": "sha256:d01f1c1ba8deb9bfcdc8ec458a28ee53eb04dd157c8f17122f85535ddd4722c5",
    "permissionPolicy": "interactive"
  }
} as const;

export const CURSOR_DISTRIBUTION_PINS = {
  "darwin-arm64": {
    "closureSha256": "257424bd48e35412091c6adfc61e4648e836757ec1d240d890bba81a24918c30",
    "executable": "node",
    "entrypoint": "index.js"
  },
  "darwin-x64": {
    "closureSha256": "6f28c799c5afdc64fbdff8a2157f565f17ae7615efe014ac389d63bf70cf2be2",
    "executable": "node",
    "entrypoint": "index.js"
  },
  "linux-x64": {
    "closureSha256": "eadb8bb8ffb0450455b15b88c9b230307a9e149958a0c452d16dd157b4633d74",
    "executable": "node",
    "entrypoint": "index.js"
  }
} as const;

export const ANTIGRAVITY_RUNTIME_VERSION = "1.5.19" as const;

export const ANTIGRAVITY_DISTRIBUTION_PINS = {
  "darwin-arm64": {
    "closureSha256": "83d5143264b2f6e944eae9dda9dbdb489e2a7805b2c5246990bf4756e0f6502c",
    "executable": "agy",
    "args": [
      "acp"
    ]
  },
  "darwin-x64": {
    "closureSha256": "4d9bca68a74eefbea4aa2545eb50b36afbd5c5b81d9f1278388611f89ec0a0ca",
    "executable": "agy",
    "args": [
      "acp"
    ]
  },
  "linux-x64": {
    "closureSha256": "8af424d013ce999900951e707888199ad63f4681ef8c5a5cd4ccae43ba60bfe6",
    "executable": "agy",
    "args": [
      "acp"
    ]
  },
  "linux-arm64": {
    "closureSha256": "abbc84893dde911e12878bb611f9e068796686259efcaf9a2bd2e312a4626c8e",
    "executable": "agy",
    "args": [
      "acp"
    ]
  }
} as const;
