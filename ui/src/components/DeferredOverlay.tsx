import { Component, Suspense, useState, type ErrorInfo, type ReactNode } from "react";
import { captureBrowserException } from "../lib/sentry";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";

interface DeferredOverlayProps {
  requested: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

function OverlayNotice({ title, onClose }: Pick<DeferredOverlayProps, "title" | "onClose">) {
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent showCloseButton={false} aria-describedby={undefined}>
      <DialogTitle>{`Couldn't open ${title.toLowerCase()}`}</DialogTitle>
      <p className="text-sm text-muted-foreground">Close this window to keep working. Reload the page before trying again.</p>
      <div className="flex justify-end"><Button variant="outline" onClick={onClose}>Close</Button></div>
    </DialogContent>
  </Dialog>;
}

class OverlayErrorBoundary extends Component<DeferredOverlayProps, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    captureBrowserException(error, { boundary: "overlay", componentStack: info.componentStack });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return this.props.requested ? <OverlayNotice title={this.props.title} onClose={this.props.onClose} /> : null;
  }
}

export function DeferredOverlay({ requested, title, onClose, children }: DeferredOverlayProps) {
  const [activated, setActivated] = useState(requested);
  if (requested && !activated) setActivated(true);
  if (!requested && !activated) return null;
  return <OverlayErrorBoundary requested={requested} title={title} onClose={onClose}>
    <Suspense fallback={null}>{children}</Suspense>
  </OverlayErrorBoundary>;
}
