import path from "node:path";
import {
  DEFAULT_FRUCTA_INSTANCE_ID,
  expandHomePrefix,
  resolveFructaConfigPathForInstance,
  resolveFructaInstanceId,
} from "../packages/shared/src/home-paths.ts";

export interface AppliedDevRunnerOptions {
  forwardedArgs: string[];
  dataDir: string | null;
}

function requireOptionValue(
  args: string[],
  index: number,
  option: string,
): string {
  const value = args[index + 1]?.trim();
  if (!value || value.startsWith("-")) {
    throw new Error(`${option} requires a value`);
  }
  return value;
}

export function applyDevRunnerOptions(
  args: string[],
  env: NodeJS.ProcessEnv = process.env,
  cwd: string = process.cwd(),
): AppliedDevRunnerOptions {
  const forwardedArgs: string[] = [];
  let dataDirRaw: string | null = null;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--data-dir" || arg === "-d") {
      dataDirRaw = requireOptionValue(args, index, arg);
      index += 1;
      continue;
    }
    if (arg.startsWith("--data-dir=")) {
      const value = arg.slice("--data-dir=".length).trim();
      if (!value) throw new Error("--data-dir requires a value");
      dataDirRaw = value;
      continue;
    }
    forwardedArgs.push(arg);
  }

  if (!dataDirRaw) {
    return { forwardedArgs, dataDir: null };
  }

  const dataDir = path.resolve(cwd, expandHomePrefix(dataDirRaw));
  const hasExplicitConfig = Boolean(env.FRUCTA_CONFIG?.trim());
  const hasExplicitContext = Boolean(env.FRUCTA_CONTEXT?.trim());

  env.FRUCTA_HOME = dataDir;
  if (!hasExplicitConfig) {
    const instanceId = resolveFructaInstanceId(
      env.FRUCTA_INSTANCE_ID ?? DEFAULT_FRUCTA_INSTANCE_ID,
    );
    env.FRUCTA_INSTANCE_ID = instanceId;
    env.FRUCTA_CONFIG = resolveFructaConfigPathForInstance({
      homeDir: dataDir,
      instanceId,
    });
  }
  if (!hasExplicitContext) {
    env.FRUCTA_CONTEXT = path.resolve(dataDir, "context.json");
  }

  return { forwardedArgs, dataDir };
}
