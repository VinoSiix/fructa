import { AGENT_ROLE_LABELS, characterStateForAgent, type Agent } from "@fructa/shared";
import { Link } from "@/lib/router";
import { agentUrl } from "@/lib/utils";
import { AgentAvatar } from "./AgentAvatar";
import { AgentStatusBadge } from "./StatusBadge";
import { Button } from "./ui/button";

/**
 * Empty Agent Chat welcome: shows who the conversation is with and their real
 * live status instead of a bare "No messages yet." line, with a direct route
 * into the crew member's profile.
 */
export function ConversationEmptyState({ agent }: { agent: Agent }) {
  const role = AGENT_ROLE_LABELS[agent.role] ?? agent.role;
  const roleIsName = role.toLocaleLowerCase() === agent.name.trim().toLocaleLowerCase();
  const subtitle = agent.title ? (roleIsName ? agent.title : `${role} · ${agent.title}`) : (roleIsName ? "" : role);
  const paused = agent.status === "paused";
  const pose = paused || agent.status === "terminated"
    ? "sleepy"
    : characterStateForAgent(agent.status);
  return (
    <div
      data-testid="conversation-empty-state"
      className="mx-auto flex max-w-sm flex-col items-center gap-3 px-4 py-4 text-center"
    >
      <AgentAvatar agent={agent} size={96} pose={pose} />
      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <h2
            className="text-base font-semibold text-foreground"
            style={{ textTransform: "none", fontSize: "1rem", letterSpacing: "normal" }}
          >
            {agent.name}
          </h2>
          <AgentStatusBadge status={agent.status} />
        </div>
        {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      <p className="text-sm text-muted-foreground">
        No messages yet.{" "}
        {paused
          ? `Messages will wait until you resume ${agent.name}.`
          : "Ask a question or share what you’re working on below."}
      </p>
      <Button variant="ghost" size="sm" asChild>
        <Link to={agentUrl(agent)}>Open profile</Link>
      </Button>
    </div>
  );
}
