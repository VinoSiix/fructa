/**
 * Name/role preview under the capsule.
 *
 * Expands/collapses between explicit pixel heights so typing the first
 * character slides the centered step up smoothly, and clearing the name slides
 * it back down. Reversing mid-transition retargets from the current height.
 * Opacity follows independently so the labels do not travel on their own.
 */
export function AgentPreview({
  agentName,
  agentRole,
}: {
  agentName: string;
  agentRole: string;
}) {
  const previewVisible = Boolean(agentName || agentRole);
  const expandedHeight = agentRole ? 48 : 28;
  return (
    <div
      className="overflow-hidden"
      style={{
        height: previewVisible ? expandedHeight : 0,
        transition: "height 260ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
    >
      <div
        className="mt-1 flex flex-col items-center gap-1"
        style={{
          opacity: previewVisible ? 1 : 0,
          transition: "opacity 180ms cubic-bezier(0.4, 0, 0.2, 1)",
        }}
      >
        <span className="flex h-6 items-center text-base font-semibold tracking-tight text-foreground">
          {agentName || " "}
        </span>
        {agentRole ? (
          <span className="flex h-4 items-center text-xs text-muted-foreground">
            {agentRole}
          </span>
        ) : null}
      </div>
    </div>
  );
}
