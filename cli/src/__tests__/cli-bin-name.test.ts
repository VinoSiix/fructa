import { afterEach, describe, expect, it } from "vitest";
import { cliCommandName, isPcBinary } from "../commands/board/bin-name.js";

describe("cliCommandName", () => {
  const previousPersona = process.env.FRUCTA_CLI_PERSONA;

  afterEach(() => {
    if (previousPersona === undefined) delete process.env.FRUCTA_CLI_PERSONA;
    else process.env.FRUCTA_CLI_PERSONA = previousPersona;
  });

  it("uses the invoked binary name in copy-paste hints", () => {
    delete process.env.FRUCTA_CLI_PERSONA;
    expect(cliCommandName(["node", "/usr/local/bin/pc"])).toBe("pc");
    expect(cliCommandName(["node", "/usr/local/bin/fructa"])).toBe("fructa");
    expect(isPcBinary(["node", "/usr/local/bin/fructa"])).toBe(false);
  });

  it("honors the explicit pc persona override", () => {
    process.env.FRUCTA_CLI_PERSONA = "pc";
    expect(cliCommandName(["node", "/usr/local/bin/fructa"])).toBe("pc");
    expect(isPcBinary(["node", "/usr/local/bin/fructa"])).toBe(true);
  });
});
