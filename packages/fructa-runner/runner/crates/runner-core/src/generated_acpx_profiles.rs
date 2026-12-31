// Generated from acpx-profiles.json, cursor-distributions.json and antigravity-distributions.json. Do not edit.
pub(crate) const QUALIFIED_ACPX_VERSION: &str = "0.22.0";
pub(crate) const ACPX_DRIVER_KIND: &str = "acpx_runtime";

#[derive(Debug)]
pub(crate) struct AcpxReleaseProfile {
    pub agent_server_package: &'static str,
    pub agent_server_version: &'static str,
    pub agent_runtime_package: Option<&'static str>,
    pub agent_runtime_version: Option<&'static str>,
    pub command_digest: &'static str,
    pub requires_provider_policy: bool,
    pub qualification_pending: bool,
}

pub(crate) fn kimi_native_closure(platform: &str, architecture: &str) -> Option<&'static str> {
    match (platform, architecture) {
        ("darwin", "arm64") => {
            Some("f1ef897b4cee8cb1a0ec812d54fab07a7ad1c78816536d54917cf3fa7eb5c818")
        }
        ("linux", "x64") => {
            Some("078e37fde183dc1ffd4b721451f5d44d4288e3e800446bc8e97c0e4ccee22e92")
        }
        _ => None,
    }
}

pub(crate) fn antigravity_native_closure(
    platform: &str,
    architecture: &str,
) -> Option<&'static str> {
    match (platform, architecture) {
        ("darwin", "arm64") => {
            Some("83d5143264b2f6e944eae9dda9dbdb489e2a7805b2c5246990bf4756e0f6502c")
        }
        ("darwin", "x64") => {
            Some("4d9bca68a74eefbea4aa2545eb50b36afbd5c5b81d9f1278388611f89ec0a0ca")
        }
        ("linux", "x64") => {
            Some("8af424d013ce999900951e707888199ad63f4681ef8c5a5cd4ccae43ba60bfe6")
        }
        ("linux", "arm64") => {
            Some("abbc84893dde911e12878bb611f9e068796686259efcaf9a2bd2e312a4626c8e")
        }
        _ => None,
    }
}

pub(crate) fn acpx_release_profile(agent: &str) -> Option<AcpxReleaseProfile> {
    Some(match agent {
        "antigravity" => AcpxReleaseProfile {
            agent_server_package: "native:antigravity-cli",
            agent_server_version: "1.5.19",
            agent_runtime_package: None,
            agent_runtime_version: None,
            command_digest:
                "sha256:ba5115ceebfe5bd6de41c64abf625ff13589ddd46b102d0ff4f10cfb9aacce29",
            requires_provider_policy: true,
            qualification_pending: false,
        },
        "grok" => AcpxReleaseProfile {
            agent_server_package: "builtin:grok-acp",
            agent_server_version: "1",
            agent_runtime_package: Some("native:grok"),
            agent_runtime_version: Some("1.0.13"),
            command_digest:
                "sha256:23415061c53160e5ca95dc9c4917cf27054fae682f790dbbc1e107786cb6ff39",
            requires_provider_policy: false,
            qualification_pending: false,
        },
        "pi" => AcpxReleaseProfile {
            agent_server_package: "pi-acp",
            agent_server_version: "0.0.33",
            agent_runtime_package: Some("@earendil-works/pi-coding-agent"),
            agent_runtime_version: Some("1.7.0"),
            command_digest:
                "sha256:c68f16a17f099f7e8e66234bc5d23895415e52d380a81b3ee32198a36d98b403",
            requires_provider_policy: true,
            qualification_pending: false,
        },
        "cursor" => AcpxReleaseProfile {
            agent_server_package: "cursor-agent",
            agent_server_version: "2026.09.26-dd393fe",
            agent_runtime_package: None,
            agent_runtime_version: None,
            command_digest:
                "sha256:5bc2aad965c36483edadebc4a1ec73c5ad80efade0f73d3f46049fee70fc250d",
            requires_provider_policy: true,
            qualification_pending: false,
        },
        "copilot" => AcpxReleaseProfile {
            agent_server_package: "@github/copilot",
            agent_server_version: "1.0.88",
            agent_runtime_package: None,
            agent_runtime_version: None,
            command_digest:
                "sha256:11572ca5349526d90bd3b67872d1a073b3770f44898980dfa521a13147d8f53f",
            requires_provider_policy: true,
            qualification_pending: false,
        },
        "claude" => AcpxReleaseProfile {
            agent_server_package: "@agentclientprotocol/claude-agent-acp",
            agent_server_version: "0.73.0",
            agent_runtime_package: Some("@anthropic-ai/claude-agent-sdk"),
            agent_runtime_version: Some("0.3.354"),
            command_digest:
                "sha256:9d73d1f0f121fb96cc8badb28c22d5bff02d8582eb2e40360a81c189e1b9422a",
            requires_provider_policy: false,
            qualification_pending: false,
        },
        "codex" => AcpxReleaseProfile {
            agent_server_package: "@agentclientprotocol/codex-acp",
            agent_server_version: "1.6.2",
            agent_runtime_package: Some("@openai/codex"),
            agent_runtime_version: Some("0.177.4"),
            command_digest:
                "sha256:407caf5f775c89916a122c655147d56355774a3dde763153fef89db611390a72",
            requires_provider_policy: false,
            qualification_pending: false,
        },
        "kimi" => AcpxReleaseProfile {
            agent_server_package: "@moonshot-ai/kimi-code",
            agent_server_version: "2.3.3",
            agent_runtime_package: None,
            agent_runtime_version: None,
            command_digest:
                "sha256:d01f1c1ba8deb9bfcdc8ec458a28ee53eb04dd157c8f17122f85535ddd4722c5",
            requires_provider_policy: true,
            qualification_pending: false,
        },
        _ => return None,
    })
}
