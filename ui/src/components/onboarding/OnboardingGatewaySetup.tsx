import { useState } from "react";
import type { AiConnectionBinding } from "@fructa/shared";
import type { AiProviderRouting } from "@fructa/shared";
import { AiProviderSetup } from "../ai-connections/AiProviderSetup";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";

type GatewayPresetProvider = "gateway" | "local" | "bedrock" | "openrouter" | "boundless";

export function OnboardingGatewaySetup({
  companyId,
  agentId,
  environmentId,
  adapterType,
  disabled,
  className,
  initialProvider,
  initialProtocol,
  initialBaseUrl,
  providerLabel,
  title,
  open,
  onOpenChange,
  showTrigger = true,
  onComplete,
}: {
  companyId: string;
  agentId?: string;
  environmentId?: string;
  adapterType: string;
  disabled?: boolean;
  className?: string;
  initialProvider?: GatewayPresetProvider;
  initialProtocol?: AiProviderRouting["protocol"];
  initialBaseUrl?: string;
  providerLabel?: string;
  title?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  showTrigger?: boolean;
  onComplete: (binding: Exclude<AiConnectionBinding, { mode: "responsible_user" }>) => void;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const dialogOpen = open ?? internalOpen;
  const setDialogOpen = onOpenChange ?? setInternalOpen;
  return (
    <>
      {showTrigger ? (
        <Button type="button" variant="ghost" className={className} disabled={disabled} onClick={() => setDialogOpen(true)}>
          Use a custom gateway
        </Button>
      ) : null}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          className="max-h-(--sz-85vh) overflow-y-auto sm:max-w-2xl"
          onKeyDown={(event) => event.stopPropagation()}
        >
          <DialogHeader>
            <DialogTitle>{title ?? (providerLabel ? `${providerLabel} connection` : "Custom gateway connection")}</DialogTitle>
            <DialogDescription>Save the connection, then choose a model and test it with your agent.</DialogDescription>
          </DialogHeader>
          <AiProviderSetup
            companyId={companyId}
            agentId={agentId}
            environmentId={environmentId}
            initialProvider={initialProvider ?? "gateway"}
            initialProtocol={initialProtocol ?? (adapterType === "codex_local" ? "responses" : "messages")}
            initialBaseUrl={initialBaseUrl}
            providerLabel={providerLabel}
            submitLabel="Save connection"
            onCancel={() => setDialogOpen(false)}
            onComplete={(binding) => {
              setDialogOpen(false);
              onComplete(binding);
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
