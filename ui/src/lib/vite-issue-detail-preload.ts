import type { Plugin } from "vite";
import {
  EARLY_AGENT_CHAT_BOOTSTRAP_GLOBAL,
  EARLY_CHAT_BOOTSTRAP_GLOBAL,
  EARLY_HEALTH_BOOTSTRAP_GLOBAL,
  EARLY_MINE_BOOTSTRAP_GLOBAL,
  EARLY_SESSION_BOOTSTRAP_GLOBAL,
  TASK_COLLECTION_PAINTED_EVENT,
} from "./issue-detail-preload-events";
import {
  MINE_ROUTE_EVALUATION_CONSTANTS,
  evaluateMineRouteDecision,
} from "./task-views";

const LAZY_EDITOR_CHUNK_FILE_RE =
  /(?:^|\/)(?:MarkdownEditor|CodeMirror|Lexical)(?:[-.]|$)|(?:codemirror|lexical|mdxeditor)/i;
const LAZY_EDITOR_MODULE_RE =
  /(?:\/src\/components\/MarkdownEditor\.tsx$|\/node_modules\/(?:@mdxeditor|@codemirror|codemirror|@lexical|lexical)\/)/i;

function isLazyEditorChunk(chunk: { fileName: string; moduleIds?: readonly string[] }): boolean {
  if (LAZY_EDITOR_CHUNK_FILE_RE.test(chunk.fileName)) return true;
  return Boolean(chunk.moduleIds?.some((id) => LAZY_EDITOR_MODULE_RE.test(id)));
}

export function preloadIssueDetail(): Plugin {
  return {
    name: "fructa-preload-issue-detail",
    apply: "build",
    transformIndexHtml(_html, { bundle }) {
      const issueDetail = Object.values(bundle ?? {}).find((chunk) =>
        chunk.type === "chunk" && chunk.moduleIds.some((id) => id.endsWith("/src/pages/IssueDetail.tsx")),
      );
      if (!issueDetail) return [];
      const agentChat = Object.values(bundle ?? {}).find((chunk) =>
        chunk.type === "chunk" && chunk.moduleIds.some((id) => id.endsWith("/src/pages/AgentChat.tsx")),
      );
      const issuesCollection = Object.values(bundle ?? {}).find((chunk) =>
        chunk.type === "chunk" && chunk.moduleIds.some((id) => id.endsWith("/src/pages/Issues.tsx")),
      );
      const inboxCollection = Object.values(bundle ?? {}).find((chunk) =>
        chunk.type === "chunk" && chunk.moduleIds.some((id) => id.endsWith("/src/pages/Inbox.tsx")),
      );
      const dashboard = Object.values(bundle ?? {}).find((chunk) =>
        chunk.type === "chunk" && chunk.moduleIds.some((id) => id.endsWith("/src/pages/Dashboard.tsx")),
      );
      const chunks = new Map(Object.values(bundle ?? {}).filter(chunk => chunk.type === "chunk").map(chunk => [chunk.fileName, chunk]));
      const collectDependencies = (rootFileName: string) => {
        const deps = new Set<string>();
        const visit = (fileName: string) => {
          const chunk = chunks.get(fileName);
          if (!chunk || deps.has(fileName)) return;
          if (fileName !== rootFileName && isLazyEditorChunk(chunk)) return;
          deps.add(fileName);
          for (const imported of chunk.imports ?? []) visit(imported);
        };
        visit(rootFileName);
        return [...deps].map(fileName => `/${fileName}`);
      };
      const issueDependencies = collectDependencies(issueDetail.fileName);
      // The chats detail route (/prefix/chats/:ref) renders AgentChat, and the
      // bare /prefix/chats entry is a redirect surface that always lands on
      // that same detail route, so both warm AgentChat's own static closure
      // at HTML time. IssueDetail's graph is reached from a chat only by the
      // dynamic route import when the user opens an issue link - fetched on
      // demand, with the pointer/focus intent handler warming the IssueDetail
      // chunk speculatively - so neither chats surface downloads that
      // speculative half.
      const agentChatDependencies = agentChat ? collectDependencies(agentChat.fileName) : issueDependencies;
      const issuesCollectionDependencies = issuesCollection ? collectDependencies(issuesCollection.fileName) : [];
      const inboxCollectionDependencies = inboxCollection ? collectDependencies(inboxCollection.fileName) : [];
      // The inbox entry surfaces are redirect surfaces: with the merged Tasks
      // shell on by default, a hard load of /prefix/inbox or /prefix/inbox/<tab>
      // lands on /prefix/issues?view=<tab>, which statically needs the Issues
      // collection closure, and every inbox view renders through the merged
      // view's lazy Inbox. Warm both closures now - deduplicated - so the
      // landing graph downloads in parallel with the app's JavaScript instead
      // of after the client-side redirect resolves. A classic-workspace
      // instance keeps the standalone Inbox and pays the Issues closure
      // speculatively; the merged default is the common case.
      const inboxLandingDependencies = [...new Set([...inboxCollectionDependencies, ...issuesCollectionDependencies])];
      // /prefix/dashboard is the default board landing and the heaviest hard
      // load: its lazy closure is only discovered after router resolution and
      // gates the first commit, while the recent-task rows that carry the LCP
      // paint are already prefetched warm at company resolution
      // (prefetchDashboardData). Warm the dashboard's static closure at HTML
      // time so it downloads in parallel with the app's JavaScript instead of
      // after the route import resolves.
      const dashboardDependencies = dashboard ? collectDependencies(dashboard.fileName) : [];
      return [{
        tag: "script",
        injectTo: "head-prepend",
        children: `(() => {
          const detailRoute = pathname => {
            const parts = pathname.split("/").filter(Boolean);
            const route = parts.length === 3 ? parts[1] : parts.length === 2 ? parts[0] : null;
            if (route === "chats") return "chats";
            if (route === "issues" && !["all", "active", "backlog", "done", "recent"].includes(parts[parts.length - 1])) return "issues";
            return null;
          };
          const collectionRoute = pathname => {
            const parts = pathname.split("/").filter(Boolean);
            const second = parts.length >= 2 ? parts[1] : null;
            const first = parts[0] ?? null;
            if (first === "inbox" || second === "inbox") return "inbox";
            if ((parts.length === 1 && (first === "issues" || first === "tasks")) || (parts.length === 2 && (second === "issues" || second === "tasks"))) return "issues_collection";
            if (parts.length === 3 && second === "issues" && ["all", "active", "backlog", "done", "recent"].includes(parts[2])) return "issues_collection";
            return null;
          };
          const evaluateMineRoute = ${evaluateMineRouteDecision.toString()};
          const mineRouteConstants = ${JSON.stringify(MINE_ROUTE_EVALUATION_CONSTANTS)};
          const minePrefix = (pathname, search) => evaluateMineRoute(pathname, search, undefined, mineRouteConstants).minePrefix;
          const append = href => {
            const link = document.createElement("link");
            link.rel = "modulepreload";
            link.href = href;
            link.crossOrigin = "";
            document.head.appendChild(link);
          };
          let requested = false;
          let collectionPainted = false;
          let taskIntent = false;
          const preload = (speculative = false, kind = "issues") => {
            if (requested) return;
            requested = true;
            if (speculative) {
              void fetch(${JSON.stringify(`/${issueDetail.fileName}`)}, { credentials: "same-origin", cache: "force-cache", priority: "low" }).then(async response => {
                await response.arrayBuffer();
                if (response.ok && response.headers.get("cache-control")?.split(",").some(value => value.trim().toLowerCase() === "immutable")) append(${JSON.stringify(`/${issueDetail.fileName}`)});
              }).catch(() => {});
              return;
            }
            for (const href of kind === "chats" ? ${JSON.stringify(agentChatDependencies)} : ${JSON.stringify(issueDependencies)}) append(href);
          };
          const startEarlyShellBootstrap = () => {
            const startedAt = Date.now();
            const opts = { credentials: "include", headers: { Accept: "application/json" }, cache: "no-store" };
            window[${JSON.stringify(EARLY_HEALTH_BOOTSTRAP_GLOBAL)}] = {
              startedAt,
              promise: fetch("/api/health", opts)
                .then(response => response.ok ? response.json() : null)
                .catch(() => null),
            };
            window[${JSON.stringify(EARLY_SESSION_BOOTSTRAP_GLOBAL)}] = {
              startedAt,
              promise: fetch("/api/auth/get-session", opts)
                .then(response => response.ok ? response.json() : null)
                .catch(() => null),
            };
          };
          const currentRoute = detailRoute(location.pathname);
          if (currentRoute) {
            preload(false, currentRoute);
            startEarlyShellBootstrap();
            // A hard load of a task starts the chat's first-frame data now, in
            // parallel with the app's JavaScript; the page adopts this answer.
            const parts = location.pathname.split("/").filter(Boolean);
            const ref = parts[parts.length - 1];
            if (parts[parts.length - 2] === "issues" && ref) {
              window[${JSON.stringify(EARLY_CHAT_BOOTSTRAP_GLOBAL)}] = {
                ref: decodeURIComponent(ref),
                startedAt: Date.now(),
                promise: fetch("/api/issues/" + ref + "/chat-bootstrap", { credentials: "include", headers: { Accept: "application/json" } })
                  .then(response => response.ok ? response.json() : null)
                  .catch(() => null),
              };
            } else if (parts.length === 3 && parts[1] === "chats" && parts[0] && parts[2]) {
              try {
                const decodedPrefix = decodeURIComponent(parts[0]);
                const decodedAgentRef = decodeURIComponent(parts[2]);
                if (decodedPrefix && !decodedPrefix.includes("/") && decodedAgentRef && !decodedAgentRef.includes("/")) {
                  window[${JSON.stringify(EARLY_AGENT_CHAT_BOOTSTRAP_GLOBAL)}] = {
                    prefix: decodedPrefix.toUpperCase(),
                    agentRef: decodedAgentRef,
                    startedAt: Date.now(),
                    promise: fetch(
                      "/api/companies/by-prefix/" + encodeURIComponent(decodedPrefix) + "/chats/" + encodeURIComponent(decodedAgentRef) + "/bootstrap",
                      { credentials: "include", headers: { Accept: "application/json" } },
                    )
                      .then(response => response.ok
                        ? response.json()
                        : (response.status === 401 || response.status === 403 ? { __earlyBootstrapHttpStatus: response.status } : null))
                      .catch(() => null),
                  };
                }
              } catch {}
            }
          } else {
            const parts = location.pathname.split("/").filter(Boolean);
            // The bare chats entry is a redirect surface: a hard load opens the
            // most recent chat, or the primary agent's, landing on the detail
            // route handled above. Warm the AgentChat closure that landing
            // statically needs now, so the chat graph downloads in parallel
            // with the app's JavaScript instead of after the client-side
            // redirect resolves.
            if (parts.length === 2 && parts[1] === "chats") {
              preload(false, "chats");
            }
            const currentCollection = collectionRoute(location.pathname);
            if (currentCollection) {
              startEarlyShellBootstrap();
            }
            if (currentCollection === "inbox") {
              for (const href of ${JSON.stringify(inboxLandingDependencies)}) append(href);
            } else if (currentCollection === "issues_collection") {
              for (const href of ${JSON.stringify(issuesCollectionDependencies)}) append(href);
            }
            const prefix = minePrefix(location.pathname, location.search);
            if (prefix) {
              // A hard load of Mine starts the snapshot fetch in parallel with
              // downloading and evaluating the app's JavaScript.
              try {
                const decodedPrefix = decodeURIComponent(prefix);
                if (decodedPrefix && !decodedPrefix.includes("/")) {
                  window[${JSON.stringify(EARLY_MINE_BOOTSTRAP_GLOBAL)}] = {
                    prefix: decodedPrefix.toUpperCase(),
                    startedAt: Date.now(),
                    promise: fetch("/api/companies/by-prefix/" + encodeURIComponent(decodedPrefix) + "/inbox/mine", {
                      credentials: "include",
                      headers: { Accept: "application/json" },
                    })
                      .then(response => response.ok ? response.json() : null)
                      .catch(() => null),
                  };
                }
              } catch {}
            }
          }
          // The dashboard is the default board landing: warm its static closure
          // at HTML time (exact /prefix/dashboard, the same route the App-level
          // prefetchDashboardData gate matches) so it downloads in parallel with
          // the app's JavaScript instead of after router resolution.
          const dashboardParts = location.pathname.split("/").filter(Boolean);
          if (dashboardParts.length === 2 && dashboardParts[1] === "dashboard") {
            for (const href of ${JSON.stringify(dashboardDependencies)}) append(href);
          }
          // A collection's task-detail chunk is large and speculative, so only
          // warm it once the list has painted AND the user shows task intent.
          window.addEventListener(${JSON.stringify(TASK_COLLECTION_PAINTED_EVENT)}, () => {
            collectionPainted = true;
            if (taskIntent) preload(true);
          }, { once: true });
          const onIntent = event => {
            const link = event.target.closest?.("a[href]");
            if (link?.origin === location.origin && detailRoute(link.pathname)) {
              taskIntent = true;
              if (collectionPainted) preload(true);
            }
          };
          document.addEventListener("pointerover", onIntent, { passive: true });
          document.addEventListener("pointerdown", onIntent, { passive: true });
          document.addEventListener("focusin", onIntent);
        })();`,
      }];
    },
  };
}
