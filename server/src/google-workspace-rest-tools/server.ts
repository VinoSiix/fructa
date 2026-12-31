import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
import type { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { lazyEsmSync } from "./lazy-esm.js";
import { GoogleWorkspaceAuthError } from "./errors.js";
import type { GoogleFetch } from "./google-http.js";
import { callGoogleWorkspaceRestTool, listGoogleWorkspaceRestTools, type GoogleWorkspaceRestService } from "./tools.js";

type McpServerModule = { Server: typeof Server };
type McpTypesModule = { CallToolRequestSchema: typeof CallToolRequestSchema; ListToolsRequestSchema: typeof ListToolsRequestSchema };
const loadMcpServer = lazyEsmSync<McpServerModule>("@modelcontextprotocol/sdk/server/index.js");
const loadMcpTypes = lazyEsmSync<McpTypesModule>("@modelcontextprotocol/sdk/types.js");

export interface GoogleWorkspaceRestServerOptions {
  fetch?: GoogleFetch;
  timeoutMs?: number;
  maxResultBytes?: number;
}

export function createGoogleWorkspaceRestServer(service: GoogleWorkspaceRestService, options: GoogleWorkspaceRestServerOptions = {}): Server {
  const { Server: McpServer } = loadMcpServer();
  const { CallToolRequestSchema, ListToolsRequestSchema } = loadMcpTypes();
  const server = new McpServer(
    { name: `fructa-google-workspace-rest-${service}`, version: "0.1.0" },
    { capabilities: { tools: {} } },
  );
  server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: listGoogleWorkspaceRestTools(service) }));
  server.setRequestHandler(CallToolRequestSchema, (request, extra) => {
    const accessToken = extra.authInfo?.token;
    if (!accessToken) throw new GoogleWorkspaceAuthError("unauthenticated");
    return callGoogleWorkspaceRestTool({
      service,
      name: request.params.name,
      arguments: request.params.arguments,
      accessToken,
      fetch: options.fetch,
      signal: extra.signal,
      timeoutMs: options.timeoutMs,
      maxResultBytes: options.maxResultBytes,
    });
  });
  return server;
}
