/**
 * Closed Google Workspace service/tool registry: connector profile table,
 * reviewed tool allowlist, service titles, and tool identity helpers.
 *
 * Dependency-free leaf split out of `google-workspace-connectors.ts` so the
 * dashboard-static activity formatter can pull `googleWorkspaceToolTitle`
 * without dragging the consent/scope-validation surface into the route's
 * static closure. The tables move verbatim from the original module; consent
 * and authorization logic stays owned by `google-workspace-connectors.ts`.
 */

export const GOOGLE_WORKSPACE_CONNECTOR_PROFILE_IDS = [
  "gmail.read", "gmail.draft", "gmail.archive", "drive.read", "drive.write", "docs.read", "docs.write",
  "sheets.read", "sheets.write", "slides.read", "slides.write", "calendar.read",
  "calendar.write", "chat.read", "chat.write", "people.read", "workspace-search.read",
  "workspace.all",
] as const;

export type GoogleWorkspaceConnectorProfileId = (typeof GOOGLE_WORKSPACE_CONNECTOR_PROFILE_IDS)[number];

export const googleWorkspaceScopeUrl = (scope: string) => `https://www.googleapis.com/auth/${scope}`;

// The reviewed tables below keep their pre-split binding name.
const auth = googleWorkspaceScopeUrl;

function def(appSlug: string, serverUrl: string, scopes: readonly string[], writeTools: readonly string[] = []) {
  return { appSlug, serverUrl, scopes, writeTools };
}

export const GOOGLE_WORKSPACE_SERVICE_PROFILES: Readonly<Record<Exclude<GoogleWorkspaceConnectorProfileId, "workspace.all">, {
  appSlug: string;
  serverUrl: string;
  scopes: readonly string[];
  writeTools: readonly string[];
}>> = {
  "gmail.read": def("gmail", "https://gmailmcp.googleapis.com/mcp/v1", [auth("gmail.readonly")]),
  "gmail.draft": def("gmail", "https://gmailmcp.googleapis.com/mcp/v1", [auth("gmail.readonly"), auth("gmail.compose")], ["create_draft"]),
  "gmail.archive": def("gmail", "https://gmailmcp.googleapis.com/mcp/v1", [auth("gmail.readonly"), auth("gmail.modify")], ["unlabel_thread"]),
  "drive.read": def("google-drive", "https://drivemcp.googleapis.com/mcp/v1", [auth("drive.readonly")]),
  "drive.write": def("google-drive", "https://drivemcp.googleapis.com/mcp/v1", [auth("drive.readonly"), auth("drive.file")], ["copy_file", "create_file"]),
  "docs.read": def("google-docs", "https://docsmcp.googleapis.com/mcp/v1", [auth("documents.readonly")]),
  "docs.write": def("google-docs", "https://docsmcp.googleapis.com/mcp/v1", [auth("documents")], ["update_doc"]),
  "sheets.read": def("google-sheets", "https://sheetsmcp.googleapis.com/mcp/v1", [auth("spreadsheets.readonly")]),
  "sheets.write": def("google-sheets", "https://sheetsmcp.googleapis.com/mcp/v1", [auth("spreadsheets")], ["update_spreadsheet", "update_values", "update_formulas", "insert_dimension"]),
  "slides.read": def("google-slides", "https://slidesmcp.googleapis.com/mcp/v1", [auth("presentations.readonly")]),
  "slides.write": def("google-slides", "https://slidesmcp.googleapis.com/mcp/v1", [auth("presentations")], ["update_presentation"]),
  "calendar.read": def("google-calendar", "https://calendarmcp.googleapis.com/mcp/v1", [auth("calendar.calendarlist.readonly"), auth("calendar.events.freebusy"), auth("calendar.events.readonly")]),
  "calendar.write": def("google-calendar", "https://calendarmcp.googleapis.com/mcp/v1", [auth("calendar.calendarlist.readonly"), auth("calendar.events")], ["create_event", "update_event", "delete_event", "respond_to_event"]),
  "chat.read": def("google-chat", "https://chatmcp.googleapis.com/mcp/v1", [auth("chat.spaces.readonly"), auth("chat.messages.readonly")]),
  "chat.write": def("google-chat", "https://chatmcp.googleapis.com/mcp/v1", [auth("chat.spaces.readonly"), auth("chat.messages.readonly"), auth("chat.messages.create")], ["send_message"]),
  "people.read": def("google-people", "https://people.googleapis.com/mcp/v1", [auth("directory.readonly"), auth("userinfo.profile"), auth("contacts.readonly")]),
  "workspace-search.read": def("google-workspace-search", "https://workspacemcp.googleapis.com/mcp/v1", [auth("gmail.readonly"), auth("drive.readonly"), auth("calendar.readonly"), auth("chat.messages.readonly")]),
};

export const GOOGLE_WORKSPACE_SERVICES = {
  gmail: "gmail.draft", drive: "drive.write", docs: "docs.write", sheets: "sheets.write",
  slides: "slides.write", calendar: "calendar.write", chat: "chat.write",
  people: "people.read", search: "workspace-search.read",
} as const;
export type GoogleWorkspaceService = keyof typeof GOOGLE_WORKSPACE_SERVICES;

export type GoogleWorkspaceToolTransport = "google_mcp" | "fructa_rest";

export const GOOGLE_WORKSPACE_TOOL_TRANSPORT: Record<GoogleWorkspaceService, GoogleWorkspaceToolTransport> = {
  gmail: "google_mcp", drive: "google_mcp", docs: "google_mcp", sheets: "google_mcp",
  slides: "google_mcp", calendar: "google_mcp", chat: "google_mcp",
  people: "google_mcp", search: "google_mcp",
};

// Each inner group is a set of authorization alternatives; every group is required.
// Keep the reviewed tool allowlist closed, even when upstream adds tools.
const one = (...scopes: string[]) => [scopes.map(auth)];
const toolScopes: Record<GoogleWorkspaceService, Record<string, string[][]>> = {
  gmail: Object.fromEntries([
    ...["get_message", "get_thread", "get_draft", "list_drafts", "list_labels", "search_threads", "list_threads", "search_messages"]
      .map((name) => [name, one("gmail.readonly")]),
    ["create_draft", one("gmail.compose")],
  ]),
  drive: Object.fromEntries([
    ...["download_file_content", "get_file_metadata", "get_file_permissions", "list_recent_files", "read_file_content", "search_files"]
      .map((name) => [name, one("drive.readonly")]),
    ...["copy_file", "create_file"].map((name) => [name, one("drive.file")]),
  ]),
  docs: { read_doc: one("documents.readonly", "documents"), update_doc: one("documents") },
  sheets: Object.fromEntries([
    ...["get_values", "get_spreadsheet"].map((name) => [name, one("spreadsheets.readonly", "spreadsheets")]),
    ...["update_spreadsheet", "update_values", "update_formulas", "insert_dimension"].map((name) => [name, one("spreadsheets")]),
  ]),
  slides: { read_presentation: one("presentations.readonly", "presentations"), update_presentation: one("presentations") },
  calendar: Object.fromEntries([
    ["list_calendars", one("calendar.calendarlist.readonly", "calendar.readonly")],
    ...["get_event", "list_events", "search_events"].map((name) => [name, one("calendar.events.readonly", "calendar.events", "calendar.readonly")]),
    ["suggest_time", one("calendar.events.freebusy", "calendar.events", "calendar.readonly")],
    ...["create_event", "update_event", "delete_event", "respond_to_event"].map((name) => [name, one("calendar.events")]),
  ]),
  chat: {
    search_conversations: one("chat.spaces.readonly"),
    list_messages: one("chat.messages.readonly"), search_messages: one("chat.messages.readonly"),
    send_message: one("chat.messages.create"),
  },
  people: {
    search_directory_people: one("directory.readonly"), search_contacts: one("contacts.readonly"),
    get_user_profile: one("userinfo.profile"),
  },
  search: { search_corpus: GOOGLE_WORKSPACE_SERVICE_PROFILES["workspace-search.read"].scopes.map((scope) => [scope]) },
};

export function googleWorkspaceToolName(service: GoogleWorkspaceService, upstreamName: string): string {
  return `${service}__${upstreamName}`;
}

/** The endpoint is derived from a closed registry, never provider annotations or caller input. */
export function googleWorkspaceToolTarget(name: string) {
  const separator = name.indexOf("__");
  const service = name.slice(0, separator) as GoogleWorkspaceService;
  if (separator < 1 || !Object.hasOwn(GOOGLE_WORKSPACE_SERVICES, service)) return null;
  const upstreamName = name.slice(separator + 2);
  const leaf = (upstreamName.split(/[.:/]/).pop() ?? upstreamName)
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/-/g, "_").toLowerCase();
  if (!Object.hasOwn(toolScopes[service], leaf)) return null;
  const profile = GOOGLE_WORKSPACE_SERVICE_PROFILES[GOOGLE_WORKSPACE_SERVICES[service]];
  return { service, upstreamName, leaf, serverUrl: profile.serverUrl, appSlug: profile.appSlug,
    requiredScopes: toolScopes[service][leaf]!, write: profile.writeTools.some((tool) => tool === leaf),
    transport: GOOGLE_WORKSPACE_TOOL_TRANSPORT[service] };
}

const GOOGLE_WORKSPACE_SERVICE_TITLES: Record<GoogleWorkspaceService, string> = {
  gmail: "Gmail", drive: "Drive", docs: "Docs", sheets: "Sheets", slides: "Slides",
  calendar: "Calendar", chat: "Chat", people: "People", search: "Workspace search",
};

export function googleWorkspaceToolTitle(name: string, title?: string | null): string | null {
  const target = googleWorkspaceToolTarget(name);
  const given = title?.trim() || null;
  if (!target) return given;
  const service = GOOGLE_WORKSPACE_SERVICE_TITLES[target.service];
  if (given?.startsWith(`${service}: `)) return given;
  const leaf = target.leaf.replace(/_/g, " ");
  return `${service}: ${given ?? leaf.charAt(0).toUpperCase() + leaf.slice(1)}`;
}

export function googleWorkspaceServiceToolNames(service: GoogleWorkspaceService): string[] {
  return Object.keys(toolScopes[service]);
}