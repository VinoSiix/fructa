import path from "node:path";
import {
  expandHomePrefix,
  resolveDefaultBackupDir as resolveSharedDefaultBackupDir,
  resolveDefaultEmbeddedPostgresDir as resolveSharedDefaultEmbeddedPostgresDir,
  resolveDefaultLogsDir as resolveSharedDefaultLogsDir,
  resolveDefaultSecretsKeyFilePath as resolveSharedDefaultSecretsKeyFilePath,
  resolveDefaultStorageDir as resolveSharedDefaultStorageDir,
  resolveHomeAwarePath,
  resolveFructaConfigPathForInstance,
  resolveFructaHomeDir,
  resolveFructaInstanceId,
  resolveFructaInstanceRoot as resolveSharedFructaInstanceRoot,
} from "@fructa/shared/home-paths";

export {
  expandHomePrefix,
  resolveHomeAwarePath,
  resolveFructaHomeDir,
  resolveFructaInstanceId,
};

export function resolveFructaInstanceRoot(instanceId?: string): string {
  return resolveSharedFructaInstanceRoot({ instanceId });
}

export function resolveDefaultConfigPath(instanceId?: string): string {
  return resolveFructaConfigPathForInstance({ instanceId });
}

export function resolveDefaultContextPath(): string {
  return path.resolve(resolveFructaHomeDir(), "context.json");
}

export function resolveDefaultCliAuthPath(): string {
  return path.resolve(resolveFructaHomeDir(), "auth.json");
}

export function resolveDefaultEmbeddedPostgresDir(instanceId?: string): string {
  return resolveSharedDefaultEmbeddedPostgresDir({ instanceId });
}

export function resolveDefaultLogsDir(instanceId?: string): string {
  return resolveSharedDefaultLogsDir({ instanceId });
}

export function resolveDefaultSecretsKeyFilePath(instanceId?: string): string {
  return resolveSharedDefaultSecretsKeyFilePath({ instanceId });
}

export function resolveDefaultStorageDir(instanceId?: string): string {
  return resolveSharedDefaultStorageDir({ instanceId });
}

export function resolveDefaultBackupDir(instanceId?: string): string {
  return resolveSharedDefaultBackupDir({ instanceId });
}

export function describeLocalInstancePaths(instanceId?: string) {
  const resolvedInstanceId = resolveFructaInstanceId(instanceId);
  const instanceRoot = resolveFructaInstanceRoot(resolvedInstanceId);
  return {
    homeDir: resolveFructaHomeDir(),
    instanceId: resolvedInstanceId,
    instanceRoot,
    configPath: resolveDefaultConfigPath(resolvedInstanceId),
    embeddedPostgresDataDir: resolveDefaultEmbeddedPostgresDir(resolvedInstanceId),
    backupDir: resolveDefaultBackupDir(resolvedInstanceId),
    logDir: resolveDefaultLogsDir(resolvedInstanceId),
    secretsKeyFilePath: resolveDefaultSecretsKeyFilePath(resolvedInstanceId),
    storageDir: resolveDefaultStorageDir(resolvedInstanceId),
  };
}

/** The instance a config file belongs to, when it sits in `<home>/instances/<id>/`. */
export function instanceIdForConfigPath(configPath: string, homeDir = resolveFructaHomeDir()): string | null {
  const directory = path.dirname(path.resolve(configPath));
  if (path.dirname(directory) !== path.join(path.resolve(homeDir), "instances")) return null;
  return path.basename(directory);
}
