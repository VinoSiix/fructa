#!/usr/bin/env node
/**
 * check-forbidden-tokens.mjs
 *
 * Scans the codebase for forbidden tokens before publishing to npm.
 * Mirrors the git pre-commit hook logic, but runs against the full
 * working tree (not just staged changes).
 *
 * Token list: .git/hooks/forbidden-tokens.txt (one per line, # comments ok).
 * If the file is missing, the check still uses the active local username when
 * available. If username detection fails, the check degrades gracefully.
 *
 * The dynamic username token can collide with functional legacy strings that
 * happen to share the machine's username (on this VPS, the product's earlier
 * internal naming). Those known-functional lines are allowlisted below with a
 * structural line matcher and a reason, following the ALLOWLIST pattern of
 * check-query-error-rendering.mjs: the exception pins the exact line shape, so
 * a future username leak anywhere else in the same file still fails the gate.
 * The allowlist applies to dynamic username tokens ONLY; tokens from
 * forbidden-tokens.txt are explicit project bans and are never suppressed.
 */

import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

function uniqueNonEmpty(values) {
  return Array.from(new Set(values.map((value) => value?.trim() ?? "").filter(Boolean)));
}

export function resolveDynamicForbiddenTokens(env = process.env, osModule = os) {
  const candidates = [env.USER, env.LOGNAME, env.USERNAME];

  try {
    candidates.push(osModule.userInfo().username);
  } catch {
    // Some environments do not expose userInfo; env vars are enough fallback.
  }

  return uniqueNonEmpty(candidates);
}

/**
 * Known-functional exceptions for the dynamic username token, as
 * "{ path, line, reason }". `line` is matched against the matched line's
 * content (the part after "path:lineno:" in git grep output) and must not
 * contain the token literal itself, so this file never flags itself.
 */
export const USERNAME_TOKEN_ALLOWLIST = [
  {
    // Bare dot-directory ignore entries group under "Local runtime artifacts";
    // the legacy dev-data-dir convention predates the product rename.
    path: ".gitignore",
    line: /^\.[a-z0-9_-]+\/$/,
    reason: "runtime-artifact dot-directory ignore entry (legacy dev data dir); not published code, not a username leak",
  },
  {
    // The legacy pre-rename agent-files contract id must stay accepted so
    // existing agent-file records remain readable; deleting it breaks data
    // compatibility.
    path: "server/src/services/agent-file-store.ts",
    line: /LEGACY_AGENT_FILES_CONTRACTS/,
    reason: "legacy pre-rename agent-files contract id kept for data compatibility; functional string, not a username leak",
  },
];

function isAllowlisted(allowlist, grepLine) {
  const match = grepLine.match(/^(.*?):(\d+):(.*)$/);
  if (!match) return false;
  const [, path, , content] = match;
  return allowlist.some((entry) => entry.path === path && entry.line.test(content));
}

export function readForbiddenTokensFile(tokensFile) {
  if (!existsSync(tokensFile)) return [];

  return readFileSync(tokensFile, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
}

export function resolveForbiddenTokens(tokensFile, env = process.env, osModule = os) {
  return uniqueNonEmpty([
    ...resolveDynamicForbiddenTokens(env, osModule),
    ...readForbiddenTokensFile(tokensFile),
  ]);
}

export function runForbiddenTokenCheck({
  repoRoot,
  tokens,
  // allowJs typechecks this file from server tests; annotate the empty-array
  // default so consumers infer string[] instead of never[].
  dynamicTokens = /** @type {string[]} */ ([]),
  allowlist = USERNAME_TOKEN_ALLOWLIST,
  exec = execSync,
  log = console.log,
  error = console.error,
}) {
  if (tokens.length === 0) {
    log("  ℹ  Forbidden tokens list is empty — skipping check.");
    return 0;
  }

  const dynamic = new Set(dynamicTokens);
  let found = false;

  for (const token of tokens) {
    try {
      const result = exec(
        `git grep -in --no-color -- ${JSON.stringify(token)} -- ':!pnpm-lock.yaml' ':!.git'`,
        { encoding: "utf8", cwd: repoRoot, stdio: ["pipe", "pipe", "pipe"] },
      );
      if (result.trim()) {
        const lines = result
          .trim()
          .split("\n")
          // The allowlist excuses only dynamic username collisions on known
          // functional lines; explicit token-file bans are never suppressed.
          .filter((line) => !(dynamic.has(token) && isAllowlisted(allowlist, line)));
        if (lines.length === 0) continue;
        if (!found) {
          error("ERROR: Forbidden tokens found in tracked files:\n");
        }
        found = true;
        for (const line of lines) {
          error(`  ${line}`);
        }
      }
    } catch {
      // git grep returns exit code 1 when no matches — that's fine
    }
  }

  if (found) {
    error("\nBuild blocked. Remove the forbidden token(s) before publishing.");
    return 1;
  }

  log("  ✓  No forbidden tokens found.");
  return 0;
}

function resolveRepoPaths(exec = execSync) {
  const repoRoot = exec("git rev-parse --show-toplevel", { encoding: "utf8" }).trim();
  const gitDir = exec("git rev-parse --git-dir", { encoding: "utf8", cwd: repoRoot }).trim();
  return {
    repoRoot,
    tokensFile: resolve(repoRoot, gitDir, "hooks/forbidden-tokens.txt"),
  };
}

function main() {
  const { repoRoot, tokensFile } = resolveRepoPaths();
  const dynamicTokens = resolveDynamicForbiddenTokens();
  const tokens = uniqueNonEmpty([...dynamicTokens, ...readForbiddenTokensFile(tokensFile)]);
  process.exit(runForbiddenTokenCheck({ repoRoot, tokens, dynamicTokens }));
}

const isMainModule = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  main();
}
