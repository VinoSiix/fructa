import type { RefObject } from "react";
import type { AgentAvatarProps } from "./AgentAvatar";
import { AgentAvatar } from "./AgentAvatar";

export interface AgentCharacterProps extends Omit<AgentAvatarProps, "pose"> {
  state?: NonNullable<AgentAvatarProps["pose"]>;
  motion?: "auto" | "still";
  transitionStates?: boolean;
  trackingRegion?: RefObject<HTMLElement | null>;
  trackingScope?: "region" | "page";
  followCursor?: boolean;
  followRotation?: boolean;
  /** Org leadership cards may animate together, within a bounded canvas budget. */
  animationGroup?: "hero" | "org-chart";
}

/**
 * Fructa's agent art is a set of illustrated produce characters with one
 * drawing per state, so a live "character" is just the avatar resolved for
 * the requested state. The old WebGL runner props remain accepted for callers.
 */
export function AgentCharacter({
  agent,
  appearance,
  size = 256,
  state = "idle",
  muted = false,
  className,
  label,
  name,
}: AgentCharacterProps) {
  return (
    <AgentAvatar
      agent={agent}
      appearance={appearance}
      size={size}
      pose={state === "rest" ? "idle" : state}
      name={name}
      label={label}
      muted={muted}
      className={className}
    />
  );
}
