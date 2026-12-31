import { describe, expect, it } from "vitest";
import { encodeEnvValue, updateEnvFileContents } from "./env-file.js";

describe("env file editor", () => {
  it("pins minimal and JSON value encoding", () => {
    expect(encodeEnvValue("plain-value", "minimal")).toBe("plain-value");
    expect(encodeEnvValue("#439edb", "minimal")).toBe('"#439edb"');
    expect(encodeEnvValue("plain-value", "json")).toBe('"plain-value"');
  });

  it("preserves unrelated content and CRLF while updating every stale duplicate", () => {
    const original = [
      "# operator comment",
      "UNKNOWN='keep this encoding'",
      "",
      "export FRUCTA_HOME = '/old path'  # managed path",
      "FRUCTA_DUPLICATE=stale",
      'FRUCTA_DUPLICATE="current"',
      "TRAILING=untouched",
      "",
    ].join("\r\n");

    const updated = updateEnvFileContents(
      original,
      {
        FRUCTA_HOME: "/new path",
        FRUCTA_DUPLICATE: "current",
        FRUCTA_WORKTREE_COLOR: "#439edb",
      },
      { valueEncoding: "minimal" },
    );

    expect(updated).toBe([
      "# operator comment",
      "UNKNOWN='keep this encoding'",
      "",
      'export FRUCTA_HOME = "/new path"  # managed path',
      "FRUCTA_DUPLICATE=current",
      'FRUCTA_DUPLICATE="current"',
      "TRAILING=untouched",
      'FRUCTA_WORKTREE_COLOR="#439edb"',
      "",
    ].join("\r\n"));
    expect(updated.replaceAll("\r\n", "")).not.toContain("\n");
  });

  it("uses JSON encoding for changed values without re-encoding current assignments", () => {
    const original = [
      "FRUCTA_CURRENT=plain-value",
      "FRUCTA_CHANGED=old",
      "UNKNOWN=\"operator value\"",
      "",
    ].join("\n");

    expect(
      updateEnvFileContents(
        original,
        {
          FRUCTA_CURRENT: "plain-value",
          FRUCTA_CHANGED: "new",
          FRUCTA_ADDED: "added",
        },
        { valueEncoding: "json" },
      ),
    ).toBe([
      "FRUCTA_CURRENT=plain-value",
      'FRUCTA_CHANGED="new"',
      'UNKNOWN="operator value"',
      'FRUCTA_ADDED="added"',
      "",
    ].join("\n"));
  });

  it("does not treat an unquoted dotenv comment as the managed value", () => {
    expect(
      updateEnvFileContents(
        ["FRUCTA_COLOR=#439edb", "FRUCTA_HOME=old# keep this comment"].join("\n"),
        {
          FRUCTA_COLOR: "#439edb",
          FRUCTA_HOME: "new",
        },
        { valueEncoding: "minimal" },
      ),
    ).toBe(
      ['FRUCTA_COLOR="#439edb"#439edb', "FRUCTA_HOME=new# keep this comment"].join("\n"),
    );
  });

  it("is a no-op when every managed duplicate is already current", () => {
    const original = [
      "export FRUCTA_HOME = '/same path' # first",
      'FRUCTA_HOME="/same path"',
      "UNKNOWN=value",
    ].join("\n");

    expect(updateEnvFileContents(original, { FRUCTA_HOME: "/same path" })).toBe(original);
  });
});
