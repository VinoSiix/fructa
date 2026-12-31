import type { ToolConnection } from "@fructa/shared";
import { redactUrlSecrets } from "@/lib/redact-url-secrets";

/** Remote address for a connection, with URL secrets redacted. */
export function connectionAddress(connection: ToolConnection): string {
  const config = connection.config ?? connection.transportConfig ?? {};
  const value = config.url ?? config.endpoint ?? config.remoteUrl;
  if (typeof value === "string" && value.trim().length > 0) return redactUrlSecrets(value);
  if (connection.transport === "local_stdio") return "Local command";
  return "Not set";
}
