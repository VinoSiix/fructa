import { describe, expect, it, vi } from "vitest";

const {
  resolveDynamicForbiddenTokens,
  resolveForbiddenTokens,
  runForbiddenTokenCheck,
  USERNAME_TOKEN_ALLOWLIST,
} = await import("../../../scripts/check-forbidden-tokens.mjs");

describe("forbidden token check", () => {
  it("derives username tokens without relying on whoami", () => {
    const tokens = resolveDynamicForbiddenTokens(
      { USER: "fructa", LOGNAME: "fructa", USERNAME: "pc" },
      {
        userInfo: () => ({ username: "fructa" }),
      } as unknown as typeof import("node:os"),
    );

    expect(tokens).toEqual(["fructa", "pc"]);
  });

  it("falls back cleanly when user resolution fails", () => {
    const tokens = resolveDynamicForbiddenTokens(
      {},
      {
        userInfo: () => {
          throw new Error("missing user");
        },
      } as unknown as typeof import("node:os"),
    );

    expect(tokens).toEqual([]);
  });

  it("merges dynamic and file-based forbidden tokens", async () => {
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");

    const tokensFile = path.join(os.tmpdir(), `forbidden-tokens-${Date.now()}.txt`);
    fs.writeFileSync(tokensFile, "# comment\nfructa\ncustom-token\n");

    try {
      const tokens = resolveForbiddenTokens(tokensFile, { USER: "fructa" }, {
        userInfo: () => ({ username: "fructa" }),
      } as unknown as typeof import("node:os"));

      expect(tokens).toEqual(["fructa", "custom-token"]);
    } finally {
      fs.unlinkSync(tokensFile);
    }
  });

  it("reports matches without leaking which token was searched", () => {
    const exec = vi
      .fn()
      .mockReturnValueOnce("server/file.ts:1:found\n")
      .mockImplementation(() => {
        throw new Error("not found");
      });
    const log = vi.fn();
    const error = vi.fn();

    const exitCode = runForbiddenTokenCheck({
      repoRoot: "/repo",
      tokens: ["fructa", "custom-token"],
      exec,
      log,
      error,
    });

    expect(exitCode).toBe(1);
    expect(exec).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledWith("ERROR: Forbidden tokens found in tracked files:\n");
    expect(error).toHaveBeenCalledWith("  server/file.ts:1:found");
    expect(error).toHaveBeenCalledWith("\nBuild blocked. Remove the forbidden token(s) before publishing.");
  });

  it("suppresses only allowlisted lines for dynamic username tokens", () => {
    const exec = vi.fn().mockReturnValue(
      [
        'a.ts:10:const x = "oldname.KNOWN_MARKER";',
        "b.ts:3:deployed under /home/oldname/srv",
      ].join("\n"),
    );
    const log = vi.fn();
    const error = vi.fn();

    const exitCode = runForbiddenTokenCheck({
      repoRoot: "/repo",
      tokens: ["oldname"],
      dynamicTokens: ["oldname"],
      allowlist: [{ path: "a.ts", line: /KNOWN_MARKER/, reason: "test exception" }],
      exec,
      log,
      error,
    });

    expect(exitCode).toBe(1);
    expect(error).not.toHaveBeenCalledWith("  a.ts:10:const x = \"oldname.KNOWN_MARKER\";");
    expect(error).toHaveBeenCalledWith("  b.ts:3:deployed under /home/oldname/srv");
  });

  it("never suppresses token-file tokens on allowlisted lines", () => {
    const exec = vi.fn().mockReturnValue('a.ts:10:const x = "banned.KNOWN_MARKER";');
    const log = vi.fn();
    const error = vi.fn();

    const exitCode = runForbiddenTokenCheck({
      repoRoot: "/repo",
      tokens: ["banned"],
      dynamicTokens: [],
      allowlist: [{ path: "a.ts", line: /KNOWN_MARKER/, reason: "test exception" }],
      exec,
      log,
      error,
    });

    expect(exitCode).toBe(1);
    expect(error).toHaveBeenCalledWith('  a.ts:10:const x = "banned.KNOWN_MARKER";');
  });

  it("keeps the real allowlist pinned to the two known functional lines", () => {
    // Structural matchers must excuse exactly the legacy-collision shapes and
    // nothing else in the same files — a username leak elsewhere still fails.
    const exec = vi
      .fn()
      .mockReturnValueOnce(
        [
          ".gitignore:112:.legacydir/",
          'server/src/services/agent-file-store.ts:24:const LEGACY_AGENT_FILES_CONTRACTS = new Set(["oldname.agent-files.v1"]);',
        ].join("\n"),
      )
      .mockImplementation(() => {
        throw new Error("not found");
      });
    const log = vi.fn();
    const error = vi.fn();

    const suppressed = runForbiddenTokenCheck({
      repoRoot: "/repo",
      tokens: ["oldname"],
      dynamicTokens: ["oldname"],
      allowlist: USERNAME_TOKEN_ALLOWLIST,
      exec,
      log,
      error,
    });
    expect(suppressed).toBe(0);

    const leakExec = vi
      .fn()
      .mockReturnValueOnce(
        [
          ".gitignore:112:.legacydir/",
          "server/src/services/agent-file-store.ts:99:const home = \"/home/oldname/data\";",
        ].join("\n"),
      )
      .mockImplementation(() => {
        throw new Error("not found");
      });
    const leakExit = runForbiddenTokenCheck({
      repoRoot: "/repo",
      tokens: ["oldname"],
      dynamicTokens: ["oldname"],
      allowlist: USERNAME_TOKEN_ALLOWLIST,
      exec: leakExec,
      log: vi.fn(),
      error,
    });
    expect(leakExit).toBe(1);
    expect(error).toHaveBeenCalledWith("  server/src/services/agent-file-store.ts:99:const home = \"/home/oldname/data\";");
  });

  it("allowlist entries never embed the token literal shape they excuse", () => {
    // The checker scans tracked files, so its own allowlist must not contain
    // a bare dot-directory entry or contract id literal that would self-flag.
    for (const entry of USERNAME_TOKEN_ALLOWLIST) {
      expect(entry.reason).not.toMatch(/^\./);
      expect(typeof entry.line.test).toBe("function");
    }
    expect(USERNAME_TOKEN_ALLOWLIST.map((entry) => entry.path)).toEqual([
      ".gitignore",
      "server/src/services/agent-file-store.ts",
    ]);
  });
});
