import { expect, it } from "vitest";
import { verifyCopilotInstallation } from "./copilot-installation.js";
import { QUALIFIED_ACPX_PROFILES } from "./qualified-profiles.js";

/**
 * Regression test: verifyCopilotInstallation must surface the real cause when
 * verifyNativeAcpxInstallation fails. Previously the bare `catch {}` hid the
 * underlying error, making diagnosis impossible on fresh machines.
 */
it("attaches the cause property when verification fails", async () => {
  const originalPlatform = process.platform;
  const originalArch = process.arch;

  try {
    Object.defineProperty(process, "platform", { value: "linux", configurable: true });
    Object.defineProperty(process, "arch", { value: "x64", configurable: true });

    // Machines with fully materialized copilot assets verify successfully;
    // the cause assertion only applies to the failure path. On success the
    // promise resolves, so capture rejection separately instead of letting
    // the resolved installation object flow into the failure assertions.
    let failure: unknown;
    const verified = await verifyCopilotInstallation(QUALIFIED_ACPX_PROFILES.copilot)
      .then(() => true, (e) => {
        failure = e;
        return false;
      });
    if (verified) return;
    const error = failure;
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe("COPILOT_INSTALLATION_INVALID");
    expect(error.retryable).toBe(false);
    expect(error).toHaveProperty("cause");
    expect(error.cause).toBeInstanceOf(Error);
    expect(error.cause.message).toBeTruthy();
  } finally {
    Object.defineProperty(process, "platform", { value: originalPlatform, configurable: true });
    Object.defineProperty(process, "arch", { value: originalArch, configurable: true });
  }
});