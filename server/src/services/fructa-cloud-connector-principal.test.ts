import { expect, it } from "vitest";
import { fructaCloudEnrollmentPrincipal } from "./fructa-cloud-connector-principal.js";

it("uses the same enrollment principal namespace for users and local board actors", () => {
  expect(fructaCloudEnrollmentPrincipal({ userId: "fixture-user", source: "session" })).toBe("user:fixture-user");
  expect(fructaCloudEnrollmentPrincipal({ source: "local_implicit" })).toBe("source:local_implicit");
  expect(fructaCloudEnrollmentPrincipal({ userId: "source:local_implicit" })).toBe("user:source:local_implicit");
  expect(fructaCloudEnrollmentPrincipal({})).toBe("source:board");
});
