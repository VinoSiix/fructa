import { describe, expect, it } from "vitest";
import { APP_DEFINITIONS } from "./app-definitions.generated.js";
import { methodMintsCredentials } from "./minted-credential-methods.js";

describe("minted credential methods", () => {
  it("agrees with the generated catalog for every app method", () => {
    for (const app of APP_DEFINITIONS) {
      for (const method of app.methods) {
        expect(methodMintsCredentials(app.slug, method.key), `${app.slug}/${method.key}`)
          .toBe(Boolean(method.credentialMinter));
      }
    }
  });
});