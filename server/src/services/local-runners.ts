export type LocalRunnerId = "ollama" | "lmstudio" | "llamacpp" | "docker" | "jan";

export interface LocalRunnerModel {
  id: string;
  online: boolean;
  backend?: string;
  description?: string;
  contextWindow?: number;
  maxOutputTokens?: number;
  vision?: boolean;
  reasoningEffort?: boolean;
}

export interface LocalRunnerInfo {
  id: LocalRunnerId;
  name: string;
  port: number;
  baseUrl: string;
  models: LocalRunnerModel[];
}

const LOCAL_RUNNERS: ReadonlyArray<{
  id: LocalRunnerId;
  name: string;
  port: number;
  path: string;
}> = [
  { id: "ollama", name: "Ollama", port: 11434, path: "/v1/models" },
  { id: "lmstudio", name: "LM Studio", port: 1234, path: "/v1/models" },
  { id: "llamacpp", name: "llama.cpp", port: 9931, path: "/v1/models" },
  { id: "docker", name: "Docker Model Runner", port: 12434, path: "/engines/v1/models" },
  { id: "jan", name: "Jan", port: 1337, path: "/v1/models" },
];

interface RawModelEntry {
  id: string;
  canonicalModel?: string;
  ownedBy?: string;
  description?: string;
  online?: boolean;
  backend?: string;
  contextWindow?: number;
  maxOutputTokens?: number;
  vision?: boolean;
  reasoningEffort?: boolean;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function positiveNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

function parseModelEntry(value: unknown): RawModelEntry | null {
  const record = asRecord(value);
  if (!record) {
    return typeof value === "string" && value.trim() ? { id: value.trim() } : null;
  }
  const candidate = record.id ?? record.name ?? record.model;
  const id = typeof candidate === "string" ? candidate.trim() : "";
  if (!id) return null;
  const meta = asRecord(record.meta);
  const onlineValue = meta?.online ?? record.online;
  const backendValue = meta?.backend ?? record.backend ?? record.owned_by;
  const descriptionValue = record.description ?? meta?.description;
  return {
    id,
    canonicalModel:
      typeof meta?.canonical_model === "string" ? meta.canonical_model.trim() : undefined,
    ownedBy: typeof record.owned_by === "string" ? record.owned_by : undefined,
    description: typeof descriptionValue === "string" ? descriptionValue : undefined,
    online: typeof onlineValue === "boolean" ? onlineValue : undefined,
    backend: typeof backendValue === "string" ? backendValue : undefined,
    contextWindow: positiveNumber(meta?.context_window ?? record.context_window),
    maxOutputTokens: positiveNumber(meta?.max_output_tokens ?? record.max_output_tokens),
    vision: typeof meta?.vision === "boolean" ? meta.vision : undefined,
    reasoningEffort:
      typeof meta?.reasoning_effort === "boolean" ? meta.reasoning_effort : undefined,
  };
}

function modelEntriesFromBody(body: unknown): RawModelEntry[] {
  let rawEntries: unknown[] = [];
  if (Array.isArray(body)) {
    rawEntries = body;
  } else {
    const record = asRecord(body);
    if (Array.isArray(record?.data)) rawEntries = record.data;
    else if (Array.isArray(record?.models)) rawEntries = record.models;
  }
  const entries: RawModelEntry[] = [];
  const seen = new Set<string>();
  for (const raw of rawEntries) {
    const entry = parseModelEntry(raw);
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    entries.push(entry);
  }
  return entries.slice(0, 100);
}

async function probeRunner(
  runner: (typeof LOCAL_RUNNERS)[number],
  timeoutMs: number,
): Promise<LocalRunnerInfo | null> {
  const url = `http://127.0.0.1:${runner.port}${runner.path}`;
  try {
    const response = await fetch(url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    const entries = modelEntriesFromBody(await response.json());
    if (entries.length === 0) return null;
    const isGateway =
      entries.some((entry) => entry.ownedBy === "local-models") ||
      entries.some((entry) => entry.online !== undefined && entry.backend !== undefined);
    // Gateways often expose one model under several aliases. Keep the
    // canonical id when it is listed, so the picker shows one chip per model.
    const canonicalIds = new Set(
      entries
        .map((entry) => entry.canonicalModel)
        .filter((id): id is string => Boolean(id)),
    );
    const canonicalEntries = entries.filter(
      (entry) =>
        !entry.canonicalModel ||
        entry.canonicalModel === entry.id ||
        !canonicalIds.has(entry.canonicalModel),
    );
    const models: LocalRunnerModel[] = canonicalEntries
      .map((entry) => ({
        id: entry.id,
        online: entry.online !== false,
        ...(entry.backend ? { backend: entry.backend } : {}),
        ...(entry.description ? { description: entry.description } : {}),
        ...(entry.contextWindow ? { contextWindow: entry.contextWindow } : {}),
        ...(entry.maxOutputTokens ? { maxOutputTokens: entry.maxOutputTokens } : {}),
        ...(entry.vision !== undefined ? { vision: entry.vision } : {}),
        ...(entry.reasoningEffort !== undefined
          ? { reasoningEffort: entry.reasoningEffort }
          : {}),
      }))
      .sort((a, b) => Number(b.online) - Number(a.online));
    return {
      id: runner.id,
      name: isGateway ? "Local gateway" : runner.name,
      port: runner.port,
      baseUrl: `http://127.0.0.1:${runner.port}${runner.path.slice(0, -"/models".length)}`,
      models,
    };
  } catch {
    return null;
  }
}

/**
 * Discover local OpenAI-compatible model servers on their conventional ports.
 * Probe each runner independently with a short bound so one stopped runner
 * never delays another.
 */
export async function probeLocalRunners(timeoutMs = 5500): Promise<LocalRunnerInfo[]> {
  const results = await Promise.all(LOCAL_RUNNERS.map((runner) => probeRunner(runner, timeoutMs)));
  return results.filter((runner): runner is LocalRunnerInfo => Boolean(runner));
}
