import { isCloudManagedInstance } from "./cloud-instance.js";

export function fructaGoogleSignInAvailable(): boolean {
  return isCloudManagedInstance();
}
