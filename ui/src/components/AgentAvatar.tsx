import { staticAgentAvatar } from "@/lib/static-agent-avatar";
import { useEffect, useState } from "react";
import { resolveAgentAppearance, type AgentAppearance, type AgentAvatarSize, type AgentAvatarView, type CharacterState } from "@fructa/shared";
import { cn } from "@/lib/utils";
import { deriveInitials } from "./Identity";
import { useAvatarInitials } from "./ui/avatar-initials";

const loadedPresetUrls = new Set<string>();

export type AvatarAgent = { id?: string; name?: string; appearance?: AgentAppearance | null; avatarUrl?: string | null };
export const avatarSizeClasses: Record<AgentAvatarSize, string> = {
  16: "size-4", 20: "size-5", 24: "size-6", 32: "size-8", 40: "size-10", 48: "size-12",
  64: "size-16", 96: "size-24", 128: "size-32", 256: "size-64", 512: "size-128",
};
export interface AgentAvatarProps {
  agent?: AvatarAgent | null;
  appearance?: AgentAppearance | null;
  size?: AgentAvatarSize;
  name?: string;
  label?: string;
  pose?: CharacterState;
  view?: AgentAvatarView;
  muted?: boolean;
  className?: string;
}

export function AgentAvatar({ agent, appearance, size = 24, name, label, pose = "rest", view, muted = false, className }: AgentAvatarProps) {
  const identity = resolveAgentAppearance(appearance ?? agent?.appearance, agent?.id);
  const { src, transform } = staticAgentAvatar(identity, size, 1, pose, muted, view);
  const { src: src2x } = staticAgentAvatar(identity, size, 2, pose, muted, view);
  const srcSet = src2x !== src ? `${src} 1x, ${src2x} 2x` : undefined;
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const initials = useAvatarInitials(deriveInitials(name ?? agent?.name ?? "Agent"));
  const [shown, setShown] = useState({ src, srcSet });
  const [outgoing, setOutgoing] = useState<{ src: string; srcSet?: string } | null>(null);

  // A pose or appearance change swaps the drawing. Promote it during render so
  // both frames commit together (no blank frame), then cross-fade the outgoing
  // one underneath the arriving one instead of replacing pixels in place.
  if (shown.src !== src || shown.srcSet !== srcSet) {
    setOutgoing(shown);
    setShown({ src, srcSet });
  }
  useEffect(() => {
    if (!outgoing) return;
    const timer = window.setTimeout(() => setOutgoing(null), 260);
    return () => window.clearTimeout(timer);
  }, [outgoing]);

  return (
    <span data-slot="agent-avatar" data-size={size} data-fructa-avatar={src.includes("/avatarsfructa/head-") ? "head" : undefined} data-fructa-pose={pose} data-fructa-muted={muted ? "true" : undefined} className={cn("relative inline-grid shrink-0 grid-cols-1 grid-rows-1 place-items-center align-middle", avatarSizeClasses[size], className)}
      role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {failedUrl === src ? <span className="text-xs text-muted-foreground">{initials}</span> : (
        <>
          {outgoing && outgoing.src !== src && (
            <img src={outgoing.src} srcSet={outgoing.srcSet} alt="" width={size} height={size}
              decoding="sync" loading="eager" style={transform ? { transform } : undefined}
              className="fructa-agent-avatar-exit pointer-events-none col-start-1 row-start-1 size-full object-contain" />
          )}
          <img src={src} srcSet={srcSet} alt="" width={size} height={size}
            decoding={identity.customAvatarAssetId ? "async" : "sync"} loading={loadedPresetUrls.has(src) ? "eager" : "lazy"}
            onLoad={identity.customAvatarAssetId ? undefined : () => { loadedPresetUrls.add(src); }}
            style={transform ? { transform } : undefined}
            className={cn("col-start-1 row-start-1 size-full object-contain", outgoing && "fructa-agent-avatar-enter")}
            onError={() => setFailedUrl(src)} />
        </>
      )}
    </span>
  );
}
