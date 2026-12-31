// Mount decision for `ReplayWorkContentVisibility` (replay-work-content.tsx).
//
// The visibility component is privacy fail-safe: work content stays masked
// unless a confirmed query answer says otherwise, and "masked" is the ABSENCE
// of `data-replay-work-content="visible"` on `<html>` (see privacy.ts) — the
// exact state of a browser that never mounted the component. So this gate can
// skip mounting it (and its lazy chunk) whenever work content cannot be shown,
// with no privacy behavior change for any install:
//
// - Core path: the session's `browserAnalytics.replayEnabled` and
//   `replayWorkContentEnabled` are both true — the same two flags the
//   component itself reads. The session read reuses the shell's existing
//   `auth.session` query key, so the gate adds no request.
// - Plugin path: an external analytics plugin set the
//   `data-ph-plugin-replay-work-content-enabled` attribute on `<html>`
//   (plugin-replay-bridge.ts). The gate subscribes to the bridge's
//   MutationObserver store, so a plugin that enables work content later
//   still mounts the component.
//
// When replay IS enabled, the component's source-list queries now start one
// chunk-fetch after the session resolves instead of at app start. The
// visibility attribute stays absent (masked) until the confirmed answer
// either way, so the change only ever delays unmasking, never advances it.

import { Suspense, lazy, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { authApi } from "@/api/auth";
import { queryKeys } from "@/lib/queryKeys";
import {
  readPluginReplayPolicySnapshot,
  readPluginReplayWorkContentEnabled,
  subscribePluginReplayPolicy,
} from "./plugin-replay-bridge";

const ReplayWorkContentVisibility = lazy(() =>
  import("./replay-work-content").then((module) => ({
    default: module.ReplayWorkContentVisibility,
  })),
);

/** Renders the replay work-content visibility component only when it could act. */
export function ReplayWorkContentGate() {
  const { data: session } = useQuery({
    queryKey: queryKeys.auth.session,
    queryFn: () => authApi.getSession(),
  });
  // Re-render when a plugin toggles the observed attributes; the render reads
  // the work-content flag through the bridge, like the component it gates.
  useSyncExternalStore(
    subscribePluginReplayPolicy,
    readPluginReplayPolicySnapshot,
    readPluginReplayPolicySnapshot,
  );
  const coreEnabled =
    session?.browserAnalytics?.replayEnabled === true &&
    session?.browserAnalytics.replayWorkContentEnabled === true;
  if (!coreEnabled && !readPluginReplayWorkContentEnabled()) return null;
  return (
    <Suspense fallback={null}>
      <ReplayWorkContentVisibility />
    </Suspense>
  );
}