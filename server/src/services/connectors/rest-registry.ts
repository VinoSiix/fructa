import { createRequire } from "node:module";
import type * as RestConnectorsModule from "./rest-registry-connectors.js";
import type { ToolRiskLevel } from "@fructa/shared";

export type Connection = { transport: string; config?: Record<string, unknown> };
export type CatalogEntry = { toolName: string; versionHash: string; schemaHash: string | null; riskLevel: string };
export type Request = (url: string, init: RequestInit) => Promise<Response>;
export interface RestConnector {
  sourceTemplateKey: string;
  name: string;
  matches(connection: Connection): boolean;
  tools: Array<{ name: string; title?: string | null; description?: string | null; inputSchema?: Record<string, unknown>; annotations?: Record<string, unknown> }>;
  risk(name: string): ToolRiskLevel;
  isCurrent(entry: CatalogEntry): boolean;
  client(connection: Connection, headers: Record<string, string>, request: Request, signal?: AbortSignal, deadlineAt?: number): {
    probe(): Promise<unknown>;
    invoke(name: string, parameters: unknown): Promise<unknown>;
  };
}

let connectorsModule: typeof RestConnectorsModule | undefined;

// Vitest transforms TypeScript through Vite, whose Node require path cannot
// resolve source `.js` specifiers to `.ts`, so tests import the connector graph
// eagerly. The server runtime loads it on first connector access.
if (process.env.VITEST) {
  connectorsModule = await import("./rest-registry-connectors.js");
}

function loadRestConnectorsModule(): typeof RestConnectorsModule {
  connectorsModule ??= createRequire(import.meta.url)("./rest-registry-connectors.js") as typeof RestConnectorsModule;
  return connectorsModule;
}

function loadRestConnectors(): readonly RestConnector[] {
  return loadRestConnectorsModule().REST_CONNECTORS;
}

/** Provider modules load on first connector access, keeping them out of startup. */
export const REST_CONNECTORS: readonly RestConnector[] = new Proxy([] as RestConnector[], {
  get(_target, property) {
    const connectors = loadRestConnectors();
    const value = Reflect.get(connectors, property, connectors);
    return typeof value === "function" ? value.bind(connectors) : value;
  },
  has(_target, property) {
    return Reflect.has(loadRestConnectors(), property);
  },
  ownKeys() {
    return Reflect.ownKeys(loadRestConnectors());
  },
  getOwnPropertyDescriptor(_target, property) {
    return Reflect.getOwnPropertyDescriptor(loadRestConnectors(), property);
  },
});

export function restConnectorFor(connection: Connection): RestConnector | undefined {
  return loadRestConnectors().find(connector => connector.matches(connection));
}
