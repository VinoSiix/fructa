/**
 * A dedicated agent tool's own call to the Fructa HTTP API, authenticated
 * as the run, so the route's company, permission and activity rules apply to
 * the tool exactly as to a direct API call. Callers parse the response.
 */
const LOOPBACK_TIMEOUT_MS = 60_000;

function fructaApiBaseUrl(apiUrl: string): string {
  return `${apiUrl.replace(/\/+$/, "").replace(/\/api$/, "")}/api`;
}

export function fetchFructaApi(input: {
  apiUrl: string;
  token: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  body?: unknown;
  headers?: Record<string, string>;
  fetcher?: typeof fetch;
}): Promise<Response> {
  const base = fructaApiBaseUrl(input.apiUrl);
  return (input.fetcher ?? fetch)(`${base}${input.path}`, {
    method: input.method,
    headers: { Authorization: `Bearer ${input.token}`, "Content-Type": "application/json", ...input.headers },
    ...(input.body !== undefined ? { body: JSON.stringify(input.body) } : {}),
    signal: AbortSignal.timeout(LOOPBACK_TIMEOUT_MS),
  });
}

export function fetchFructaApiMultipart(input: {
  apiUrl: string;
  token: string;
  method?: "POST" | "PUT" | "PATCH";
  path: string;
  form: FormData;
  headers?: Record<string, string>;
  timeoutMs?: number;
  fetcher?: typeof fetch;
}): Promise<Response> {
  const base = fructaApiBaseUrl(input.apiUrl);
  return (input.fetcher ?? fetch)(`${base}${input.path}`, {
    method: input.method ?? "POST",
    headers: { Authorization: `Bearer ${input.token}`, ...input.headers },
    body: input.form,
    signal: AbortSignal.timeout(input.timeoutMs ?? LOOPBACK_TIMEOUT_MS),
  });
}
