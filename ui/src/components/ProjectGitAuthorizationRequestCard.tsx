import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { lazy, Suspense, useState, type ReactNode } from "react";
import type { RequestConfirmationInteraction } from "@fructa/shared";
import { describeError } from "@/api/errors";
import { Button } from "./ui/button";
import { ProjectGitConnectionChoice } from "./ProjectGitConnectionChoice";
import { MarkdownBody, type MarkdownExternalReferenceMap } from "./MarkdownBody";

// The connect dialog is this card's only path into the connection setup
// chunk (~492 KB raw, which also carries the motion runtime), and it opens
// only on an explicit "Connect" click. Thread routes render this card for
// GitHub authorization requests, so the flow loads with its own chunk instead
// of riding every thread that shows the card. The dialog frame is already
// open while the chunk resolves; the spinner fallback keeps the empty panel
// from reading as vanished content.
const ConnectionSetupFlow = lazy(() =>
  import("@/features/connections/ConnectionSetupFlow").then((module) => ({ default: module.ConnectionSetupFlow })));

export function ProjectGitAuthorizationRequestCard({ interaction, onAccept, onReject, footerSlot, externalReferences }: {
  interaction: RequestConfirmationInteraction;
  onAccept?: (grantId: string) => Promise<void> | void;
  onReject?: () => Promise<void> | void;
  footerSlot?: ReactNode;
  externalReferences?: MarkdownExternalReferenceMap;
}) {
  const client = useQueryClient();
  const [connecting, setConnecting] = useState(false);
  const [selected, setSelected] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async (action: () => Promise<void> | void) => {
    setPending(true); setError(null);
    try { await action(); } catch (error) { setError(describeError(error).body); }
    finally { setPending(false); }
  };
  if (interaction.status !== "pending") return <p className="text-sm text-muted-foreground">
    {interaction.status === "accepted" ? "GitHub access authorized. Fructa will prepare the repositories and resume this task."
      : "GitHub access was not authorized."}
  </p>;
  return <div className="space-y-4">
    <MarkdownBody externalReferences={externalReferences}>{interaction.payload.prompt}</MarkdownBody>
    {onAccept ? <ProjectGitConnectionChoice companyId={interaction.companyId} projectId={interaction.payload.projectGitAuthorization?.projectId} value={selected} onChange={setSelected} disabled={pending} onConnect={() => setConnecting(true)} />
      : <p className="text-sm text-muted-foreground">Waiting for a project editor to authorize their GitHub connection.</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex items-center justify-between gap-2">
      {footerSlot ?? <span />}
      <div className="flex items-center gap-2">
        {onReject && <Button type="button" variant="ghost" disabled={pending} onClick={() => void act(onReject)}>Decline</Button>}
        {onAccept && <Button type="button" disabled={!selected || pending} onClick={() => void act(() => onAccept(selected))}>
          {pending ? "Authorizing…" : "Authorize and continue"}
        </Button>}
      </div>
    </div>
    <Dialog open={connecting} onOpenChange={setConnecting}>
      <DialogContent showCloseButton={false} aria-describedby={undefined} className="max-h-(--sz-calc-18) overflow-y-auto sm:max-w-2xl">
        <DialogTitle className="sr-only">Connect GitHub</DialogTitle>
        {connecting && (
          <Suspense fallback={<span className="flex items-center justify-center p-8"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></span>}>
            <ConnectionSetupFlow host="dialog" serviceSlug="github" forceNewConnection
              onCancel={() => setConnecting(false)} onComplete={() => {
                void client.invalidateQueries({ queryKey: ["project-git-authorization-options", interaction.companyId] });
                setConnecting(false);
              }} />
          </Suspense>
        )}
      </DialogContent>
    </Dialog>
  </div>;
}
