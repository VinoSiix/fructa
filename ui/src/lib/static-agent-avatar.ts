import type { AgentAppearance, AgentAvatarSize, AgentAvatarView, CharacterState } from "@fructa/shared";
import { agentAvatarUrl } from "@/lib/agent-avatar-url";
import { fructaCrewAvatarUrl, fructaCrewHeadUrl, fructaCrewPose } from "@/lib/fructa-crew";

/**
 * Fructa agents are the illustrated produce crew. Uploaded avatars still win;
 * every preset appearance resolves to its crew member and current pose.
 */
export function staticAgentAvatar(
  appearance: AgentAppearance,
  size: AgentAvatarSize,
  scale: 1 | 2,
  pose: CharacterState = "rest",
  muted = false,
  view: AgentAvatarView = "front",
) {
  if (appearance.customAvatarAssetId) {
    return {
      src: agentAvatarUrl(appearance, size, scale, pose, muted, "transparent", view),
      transform: undefined,
    };
  }
  const crewPose = fructaCrewPose(pose);
  // Small idle renderings use the close face crop so thin characters (carrot,
  // banana) stay readable; active poses keep their full-body state drawing.
  const src = size <= 48 && crewPose === "idle"
    ? fructaCrewHeadUrl(appearance)
    : fructaCrewAvatarUrl(appearance, crewPose);
  return {
    src,
    transform: undefined,
  };
}
