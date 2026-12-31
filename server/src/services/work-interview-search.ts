import { getConnectableAppDefinition } from "@fructa/shared";

export async function searchPublicWork(query: string) {
  const method = getConnectableAppDefinition("exa")?.methods.find(method => method.key === "public-search");
  const endpoint = method?.defaults?.serverUrl;
  if (typeof endpoint !== "string") return null;
  // Deferred to keep the MCP SDK client graph out of server startup.
  const [{ Client }, { StreamableHTTPClientTransport }] = await Promise.all([
    import("@modelcontextprotocol/sdk/client/index.js"),
    import("@modelcontextprotocol/sdk/client/streamableHttp.js"),
  ]);
  const client = new Client({ name: "fructa-work-interview", version: "1" });
  const signal = AbortSignal.timeout(12_000);
  try {
    const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
      requestInit: { redirect: "error" },
      fetch: (input, init) => fetch(input, { ...init, redirect: "error", signal }),
    });
    await client.connect(transport, { signal });
    const result = await client.callTool({
      name: "web_search_exa", arguments: { query },
    }, undefined, { signal });
    if (result.isError || !Array.isArray(result.content)) return null;
    const excerpts = result.content.flatMap(item => item.type === "text" && typeof item.text === "string" ? [item.text] : []);
    return excerpts.join("\n").trim().slice(0, 8000) || null;
  } catch {
    return null;
  } finally {
    await client.close().catch(() => {});
  }
}
