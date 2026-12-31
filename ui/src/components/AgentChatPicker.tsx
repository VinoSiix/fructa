import { lazy, Suspense, type ReactNode } from "react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { AgentChatPickerResultsProps } from "./AgentChatPickerResults";

const AgentChatPickerResults = lazy(() =>
  import("./AgentChatPickerResults").then((module) => ({ default: module.AgentChatPickerResults })),
);

export interface AgentChatPickerProps extends Omit<AgentChatPickerResultsProps, "onComplete"> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger?: ReactNode;
}

export function AgentChatPicker({ open, onOpenChange, trigger, ...props }: AgentChatPickerProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent aria-describedby={undefined} className="gap-0 overflow-hidden p-0 sm:max-w-md">
        <div className="px-4 pt-4 pb-3">
          <DialogTitle>Chat with an agent</DialogTitle>
          {props.existingChatAgentIds && <p className="mt-2 text-sm text-muted-foreground">One conversation per agent. Pick up where you left off.</p>}
        </div>
        {/* The dialog unmounts its content on close, so each search starts empty. */}
        {/* The cmdk list is its own chunk: it loads on first open, not at startup. */}
        <Suspense fallback={<p role="status" className="p-4 text-sm text-muted-foreground">Loading agents…</p>}>
          <AgentChatPickerResults key={String(open)} {...props} onComplete={() => onOpenChange(false)} />
        </Suspense>
      </DialogContent>
    </Dialog>
  );
}