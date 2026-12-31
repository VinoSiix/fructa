import {
  fructaCloudConnectorEnrollmentStatus,
  type FructaCloudConnectorEnrollmentStatus,
} from "./fructa-cloud-connector-enrollment.js";
import {
  createFructaCloudConnector,
  isTransientFructaCloudConnectorError,
  fructaCloudConnectorConfigFromEnv,
} from "./fructa-cloud-connector.js";

export async function reconcileFructaCloudConnectorEnrollmentStatus(
  env: NodeJS.ProcessEnv = process.env,
  request: typeof fetch = fetch,
  onRemoved?: () => Promise<unknown>,
): Promise<FructaCloudConnectorEnrollmentStatus> {
  const local = fructaCloudConnectorEnrollmentStatus(env);
  if (!local.configured) return local;
  const config = fructaCloudConnectorConfigFromEnv(env);
  if (!config) return { ...local, configured: false, status: "not_configured" };
  try {
    const status = await createFructaCloudConnector({ config, request }).getConfirmedInstanceStatus();
    if (status === "active") return { ...local, configured: true, status: "active" };
    if (status === "suspended") return { ...local, configured: false, status: "suspended" };
    if (status === "removed") await onRemoved?.().catch(() => undefined);
    return { ...local, configured: false, status: "not_configured" };
  } catch (error) {
    return {
      ...local,
      configured: false,
      status: isTransientFructaCloudConnectorError(error) ? "unreachable" : "unverified",
    };
  }
}
