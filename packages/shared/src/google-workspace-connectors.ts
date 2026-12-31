import {
  GOOGLE_WORKSPACE_CONNECTOR_PROFILE_IDS,
  GOOGLE_WORKSPACE_SERVICE_PROFILES,
  GOOGLE_WORKSPACE_SERVICES,
  GOOGLE_WORKSPACE_TOOL_TRANSPORT,
  googleWorkspaceScopeUrl as auth,
  googleWorkspaceServiceToolNames,
  googleWorkspaceToolName,
  googleWorkspaceToolTarget,
  googleWorkspaceToolTitle,
  type GoogleWorkspaceConnectorProfileId,
  type GoogleWorkspaceService,
  type GoogleWorkspaceToolTransport,
} from "./google-workspace-tool-registry.js";

// Barrel surface unchanged: the dependency-free tool-registry leaf symbols
// re-export from here; consumers deep-import the leaf when they only need it.
export {
  GOOGLE_WORKSPACE_CONNECTOR_PROFILE_IDS,
  GOOGLE_WORKSPACE_SERVICES,
  GOOGLE_WORKSPACE_TOOL_TRANSPORT,
  googleWorkspaceServiceToolNames,
  googleWorkspaceToolName,
  googleWorkspaceToolTarget,
  googleWorkspaceToolTitle,
};
export type {
  GoogleWorkspaceConnectorProfileId,
  GoogleWorkspaceService,
  GoogleWorkspaceToolTransport,
};

export const GOOGLE_WORKSPACE_OFFICIAL_SLUG = "google-workspace";
export const GOOGLE_WORKSPACE_CLOSED_BETA_SLUG = "google-workspace-closed-beta";
export const GOOGLE_WORKSPACE_UNIFIED_SLUGS = [
  GOOGLE_WORKSPACE_OFFICIAL_SLUG,
  GOOGLE_WORKSPACE_CLOSED_BETA_SLUG,
] as const;

export function isGoogleWorkspaceUnifiedSlug(slug: unknown): boolean {
  return slug === GOOGLE_WORKSPACE_OFFICIAL_SLUG || slug === GOOGLE_WORKSPACE_CLOSED_BETA_SLUG;
}

export const GOOGLE_WORKSPACE_CLOSED_BETA_ALPHA_NOTICE =
  "This connector is in alpha, you will have to reconnect when the official Fructa Google Connector is released.";

const WORKSPACE_GROUP_APIS: Record<keyof GoogleWorkspaceServiceSelection, readonly string[]> = {
  gmail: ["Gmail API", "Gmail MCP API"],
  drive: [
    "Google Drive API",
    "Drive MCP API",
    "Google Docs API",
    "Docs MCP API",
    "Google Sheets API",
    "Sheets MCP API",
    "Google Slides API",
    "Slides MCP API",
  ],
  calendar: ["Google Calendar API", "Calendar MCP API"],
};

export function googleWorkspaceApisForSelection(selection: GoogleWorkspaceServiceSelection): string[] {
  return GOOGLE_WORKSPACE_SERVICE_GROUPS.flatMap((group) =>
    selection[group.id] ? [...WORKSPACE_GROUP_APIS[group.id]] : [],
  );
}

export type GoogleWorkspaceServiceSelection = Partial<Record<"gmail" | "drive" | "calendar", "read" | "write">>;
export const GOOGLE_WORKSPACE_DEFAULT_SELECTION: GoogleWorkspaceServiceSelection = { gmail: "write", drive: "write", calendar: "write" };
export const GOOGLE_WORKSPACE_SERVICE_GROUPS = [
  { id: "gmail", name: "Gmail", brandKey: "gmail", read: ["gmail.read"], write: ["gmail.draft"] },
  { id: "drive", name: "Drive", brandKey: "google-drive", description: "Docs, Sheets, and Slides", read: ["drive.read", "docs.read", "sheets.read", "slides.read"], write: ["drive.write", "docs.write", "sheets.write", "slides.write"] },
  { id: "calendar", name: "Calendar", brandKey: "google-calendar", read: ["calendar.read"], write: ["calendar.write"] },
] as const;

/** Derive resource permissions from closed service groups, never client-supplied scope strings. */
export function googleWorkspaceSelectedScopes(selection: GoogleWorkspaceServiceSelection): string[] {
  return [...new Set(GOOGLE_WORKSPACE_SERVICE_GROUPS.flatMap(group => {
    const access = selection[group.id];
    return access ? [
      ...group[access].flatMap(profile => GOOGLE_WORKSPACE_CONNECTOR_PROFILES[profile].scopes),
      ...(SELECTION_ADDED_SCOPES[group.id]?.[access] ?? []),
    ] : [];
  }))].sort();
}

/** Keep provider consent inside this request, including a provider's read-only downgrade. */
export function googleWorkspaceEffectiveScopes(requested: readonly string[], granted: readonly string[]): string[] {
  const implies: Record<string, string[]> = {
    documents: ["documents.readonly"], spreadsheets: ["spreadsheets.readonly"],
    presentations: ["presentations.readonly"],
    "calendar.events": ["calendar.events.readonly"],
    "calendar.readonly": ["calendar.calendarlist.readonly", "calendar.events.readonly", "calendar.events.freebusy"],
  };
  const expand = (scopes: readonly string[]) => new Set(scopes.flatMap(scope => [scope, ...(implies[scope.replace("https://www.googleapis.com/auth/", "")] ?? []).map(value => `https://www.googleapis.com/auth/${value}`)]));
  const allowed = expand(requested);
  const effective = [...expand(granted)].filter(scope => allowed.has(scope));
  return effective.filter(scope => !effective.some(broader => broader !== scope && (implies[broader.replace("https://www.googleapis.com/auth/", "")] ?? []).some(value => scope === `https://www.googleapis.com/auth/${value}`))).sort();
}

export function googleWorkspaceSelectionForScopes(scopes: readonly string[]): GoogleWorkspaceServiceSelection {
  const selection: GoogleWorkspaceServiceSelection = {};
  for (const group of GOOGLE_WORKSPACE_SERVICE_GROUPS) {
    const writes = group.write.flatMap(profile => GOOGLE_WORKSPACE_CONNECTOR_PROFILES[profile].scopes);
    const reads = group.read.flatMap(profile => GOOGLE_WORKSPACE_CONNECTOR_PROFILES[profile].scopes);
    if (writes.every(scope => scopes.includes(scope))) selection[group.id] = "write";
    else if (reads.some(scope => scopes.includes(scope))) selection[group.id] = "read";
  }
  return selection;
}

export interface GoogleWorkspaceDraftBinding {
  companyId: string;
  connectionId: string;
  actorType: string | null;
  actorId: string | null;
  grantKind: "user" | "agent" | "organization";
  subjectId: string | null;
}

export function googleWorkspaceDraftRequestedScopes(
  value: unknown,
  binding: GoogleWorkspaceDraftBinding,
): string[] | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const draft = value as Record<string, unknown>;
  if (!binding.actorType || !binding.actorId || draft.version !== 1
    || Object.entries(binding).some(([key, expected]) => draft[key] !== expected)) return null;
  const scopes = draft.requestedScopes;
  const allowed = new Set(GOOGLE_WORKSPACE_SERVICE_GROUPS.flatMap(group =>
    [...group.read, ...group.write].flatMap(profile => GOOGLE_WORKSPACE_CONNECTOR_PROFILES[profile].scopes)));
  if (!Array.isArray(scopes) || scopes.length === 0 || scopes.length > allowed.size
    || scopes.some(scope => typeof scope !== "string" || !allowed.has(scope))) return null;
  return [...new Set(scopes)].sort();
}

const SELECTION_ADDED_SCOPES: Partial<Record<keyof GoogleWorkspaceServiceSelection, Partial<Record<"read" | "write", readonly string[]>>>> = {
  calendar: { write: [auth("calendar.events.freebusy")] },
};

export const GOOGLE_WORKSPACE_SUBMITTED_SCOPES: readonly string[] = Object.freeze([
  "gmail.readonly", "gmail.compose",
  "drive.readonly", "drive.file",
  "documents.readonly", "documents",
  "spreadsheets.readonly", "spreadsheets",
  "presentations.readonly", "presentations",
  "calendar.calendarlist.readonly", "calendar.events.readonly", "calendar.events.freebusy", "calendar.events",
].map(auth));

/** One consent request, containing only scopes already reviewed for our services. */
export const GOOGLE_WORKSPACE_CONNECTOR_PROFILES = {
  ...GOOGLE_WORKSPACE_SERVICE_PROFILES,
  "workspace.all": {
    appSlug: "google-workspace",
    serverUrl: "https://workspacemcp.googleapis.com/mcp/v1",
    scopes: GOOGLE_WORKSPACE_SUBMITTED_SCOPES,
    writeTools: [] as readonly string[],
  },
};

export function googleWorkspaceProfileWithinSubmittedScopes(profile: GoogleWorkspaceConnectorProfileId): boolean {
  return GOOGLE_WORKSPACE_CONNECTOR_PROFILES[profile].scopes.every((scope) => GOOGLE_WORKSPACE_SUBMITTED_SCOPES.includes(scope));
}

export function isGoogleWorkspaceToolGranted(name: string, scopes: readonly string[]): boolean {
  const target = googleWorkspaceToolTarget(name);
  return Boolean(target && target.requiredScopes.every((alternatives) => alternatives.some((scope) => scopes.includes(scope))));
}

export function googleWorkspaceSubmittedScopesIn(scopes: readonly string[]): string[] {
  return [...new Set(scopes.filter((scope) => GOOGLE_WORKSPACE_SUBMITTED_SCOPES.includes(scope)))];
}

export function isGoogleWorkspaceScopeGrant(scopes: readonly string[]): boolean {
  return scopes.length > 0 && scopes.every((scope) => GOOGLE_WORKSPACE_SUBMITTED_SCOPES.includes(scope));
}

export function googleWorkspaceServiceGranted(service: GoogleWorkspaceService, scopes: readonly string[]): boolean {
  return googleWorkspaceServiceToolNames(service).some((name) => isGoogleWorkspaceToolGranted(googleWorkspaceToolName(service, name), scopes));
}

/** Requested scopes and connection-wide defaults are never evidence of consent. */
export function googleWorkspaceGrantedScopes(grant: { providerTenant?: unknown } | null): string[] {
  const tenant = grant?.providerTenant as { oauth?: { scopes?: unknown; scopeSource?: unknown } } | undefined;
  const oauth = tenant?.oauth;
  if (oauth?.scopeSource === "requested_fallback" || !Array.isArray(oauth?.scopes)) return [];
  return oauth.scopes.filter((scope): scope is string => typeof scope === "string");
}

export function isGoogleWorkspaceConnectorProfileId(value: string): value is GoogleWorkspaceConnectorProfileId {
  return Object.prototype.hasOwnProperty.call(GOOGLE_WORKSPACE_CONNECTOR_PROFILES, value);
}

export const GOOGLE_WORKSPACE_APP_SLUGS: readonly string[] = Object.freeze([
  ...new Set([
    ...Object.values(GOOGLE_WORKSPACE_CONNECTOR_PROFILES).map((profile) => profile.appSlug),
    GOOGLE_WORKSPACE_CLOSED_BETA_SLUG,
  ]),
]);

export function isGoogleWorkspaceSourceTemplateKey(key: unknown): boolean {
  return typeof key === "string" && GOOGLE_WORKSPACE_APP_SLUGS.includes(key);
}

function asConfigRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function isGoogleWorkspaceConnectionConfig(config: unknown, transportConfig?: unknown, applicationMetadata?: unknown): boolean {
  const record = asConfigRecord(config);
  const metadata = asConfigRecord(applicationMetadata);
  const key = record.sourceTemplateKey ?? asConfigRecord(transportConfig).sourceTemplateKey ?? metadata.sourceTemplateKey ?? metadata.source;
  if (isGoogleWorkspaceSourceTemplateKey(key)) return true;
  const profile = asConfigRecord(record.oauth).connectorProfile;
  return typeof profile === "string" && isGoogleWorkspaceConnectorProfileId(profile);
}
