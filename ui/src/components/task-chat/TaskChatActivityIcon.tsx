import { AgentAvatar } from "@/components/AgentAvatar";
import { cn } from "@/lib/utils";
import { useTaskChatAgentIdentity } from "./TaskChatAgentIdentityContext";
import type { ToolIcon } from "./tool-taxonomy";

/**
 * Activity row glyph: the target agent's avatar once its identity resolves
 * against the company agent list, otherwise the tool's lucide icon.
 */
export function TaskChatActivityIcon({ presentation, className, testId }: {
  presentation: { icon: ToolIcon; agentName?: string };
  className?: string;
  testId?: string;
}) {
  const lookup = useTaskChatAgentIdentity();
  const agent = presentation.agentName ? lookup(presentation.agentName) : null;
  if (agent) {
    return <AgentAvatar agent={agent} name={presentation.agentName} size={16} className={cn("shrink-0", className)} />;
  }
  const Icon = presentation.icon;
  return <Icon className={className} aria-hidden="true" data-testid={testId} />;
}