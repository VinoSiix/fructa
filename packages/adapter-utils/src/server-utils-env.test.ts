import { describe, expect, it } from "vitest";
import { sanitizeInheritedFructaEnv } from "./server-utils.js";

describe("sanitizeInheritedFructaEnv", () => {
  it("drops the host-only Fructa CLI command pointer", () => {
    expect(sanitizeInheritedFructaEnv({
      FRUCTA_CMD: "node /missing/fructa/dist/index.js",
      FRUCTA_RUNTIME_API_URL: "http://127.0.0.1:3100",
      PATH: "/usr/bin",
    })).toEqual({
      FRUCTA_RUNTIME_API_URL: "http://127.0.0.1:3100",
      PATH: "/usr/bin",
    });
  });
});
