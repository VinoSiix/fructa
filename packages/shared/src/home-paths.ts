import os from "node:os";
import path from "node:path";

export const DEFAULT_FRUCTA_INSTANCE_ID = "default";
export const FRUCTA_CONFIG_BASENAME = "config.json";
export const FRUCTA_ENV_FILENAME = ".env";

const PATH_SEGMENT_RE = /^[a-zA-Z0-9_-]+$/;

export function expandHomePrefix(value: string): string {
  if (value === "~") return os.homedir();
  if (value.startsWith("~/")) return path.resolve(os.homedir(), value.slice(2));
  return value;
}

export function resolveFructaHomeDir(homeOverride?: string): string {
  const raw = homeOverride?.trim() || process.env.FRUCTA_HOME?.trim();
  if (raw) return path.resolve(expandHomePrefix(raw));
  return path.resolve(os.homedir(), ".fructa");
}

export function resolveFructaInstanceId(instanceIdOverride?: string): string {
  const raw = instanceIdOverride?.trim() || process.env.FRUCTA_INSTANCE_ID?.trim() || DEFAULT_FRUCTA_INSTANCE_ID;
  if (!PATH_SEGMENT_RE.test(raw)) {
    throw new Error(`Invalid FRUCTA_INSTANCE_ID '${raw}'.`);
  }
  return raw;
}

export function resolveFructaInstanceRoot(input: {
  homeDir?: string;
  instanceId?: string;
} = {}): string {
  return path.resolve(resolveFructaHomeDir(input.homeDir), "instances", resolveFructaInstanceId(input.instanceId));
}

export function resolveFructaInstanceConfigPath(input: {
  homeDir?: string;
  instanceId?: string;
} = {}): string {
  return path.resolve(resolveFructaInstanceRoot(input), FRUCTA_CONFIG_BASENAME);
}

export function resolveFructaConfigPathForInstance(input: {
  homeDir?: string;
  instanceId?: string;
} = {}): string {
  return resolveFructaInstanceConfigPath(input);
}

export function resolveFructaEnvPathForConfig(configPath: string): string {
  return path.resolve(path.dirname(configPath), FRUCTA_ENV_FILENAME);
}

export function resolveDefaultEmbeddedPostgresDir(input: {
  homeDir?: string;
  instanceId?: string;
} = {}): string {
  return path.resolve(resolveFructaInstanceRoot(input), "db");
}

export function resolveDefaultLogsDir(input: {
  homeDir?: string;
  instanceId?: string;
} = {}): string {
  return path.resolve(resolveFructaInstanceRoot(input), "logs");
}

export function resolveDefaultSecretsKeyFilePath(input: {
  homeDir?: string;
  instanceId?: string;
} = {}): string {
  return path.resolve(resolveFructaInstanceRoot(input), "secrets", "master.key");
}

export function resolveDefaultStorageDir(input: {
  homeDir?: string;
  instanceId?: string;
} = {}): string {
  return path.resolve(resolveFructaInstanceRoot(input), "data", "storage");
}

export function resolveDefaultBackupDir(input: {
  homeDir?: string;
  instanceId?: string;
} = {}): string {
  return path.resolve(resolveFructaInstanceRoot(input), "data", "backups");
}

export function resolveHomeAwarePath(value: string): string {
  return path.resolve(expandHomePrefix(value));
}
