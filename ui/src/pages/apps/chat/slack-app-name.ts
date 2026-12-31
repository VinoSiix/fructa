import { defaultSlackAppConfiguration } from "@fructa/shared";

export function defaultSlackAppName(agentName: string): string {
  return defaultSlackAppConfiguration(agentName).appName;
}
