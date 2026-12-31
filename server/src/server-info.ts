import { execFile, execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import type { ServerGitInfo, ServerGitLocalChanges, ServerInfoSnapshot } from "@fructa/shared";
import { parseBuildCommit, readBuildCommit } from "./build-commit.js";

export type { ServerGitInfo, ServerInfoSnapshot };

type GitCommand = () => string;
type AsyncGitCommand = () => Promise<string>;
type BuildCommitCommand = () => string | null;

const SHORT_SHA_RE = /^[0-9a-f]{7,40}$/i;

// The synchronous (boot/restart) and asynchronous (request-path) probes must
// run the exact same git commands; these argv lists are the single source so
// the two paths cannot drift.
const GIT_SHOW_ARGS = ["show", "-s", "--format=%H%n%h%n%s%n%cI", "HEAD"];
const GIT_STATUS_ARGS = ["status", "--porcelain=v1", "--untracked-files=normal"];
const GIT_BRANCH_ARGS = ["symbolic-ref", "--quiet", "--short", "HEAD"];
const GIT_PROBE_TIMEOUT_MS = 1500;

function workingDirectoryIsInsideGitCheckout(): boolean {
  if (process.env.GIT_DIR) return true;
  let directory = process.cwd();
  for (;;) {
    if (existsSync(join(directory, ".git"))) return true;
    const parent = dirname(directory);
    if (parent === directory) return false;
    directory = parent;
  }
}

function defaultGitCommand() {
  if (!workingDirectoryIsInsideGitCheckout()) {
    throw new Error("The working directory is not inside a Git checkout");
  }
  return execFileSync(
    "git",
    [...GIT_SHOW_ARGS],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: GIT_PROBE_TIMEOUT_MS,
    },
  );
}

function defaultGitStatusCommand() {
  return execFileSync(
    "git",
    [...GIT_STATUS_ARGS],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: GIT_PROBE_TIMEOUT_MS,
    },
  );
}

function defaultGitBranchCommand() {
  return execFileSync(
    "git",
    [...GIT_BRANCH_ARGS],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: GIT_PROBE_TIMEOUT_MS,
    },
  );
}

// Async mirror of the probe runner: `promisify(execFile)` resolves
// `{ stdout, stderr }` through Node's custom wrapper, and the spawn runs off
// the event loop instead of blocking it for the duration.
const execFileAsync = promisify(execFile);

async function runGitProbeAsync(args: readonly string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", [...args], {
    encoding: "utf8",
    timeout: GIT_PROBE_TIMEOUT_MS,
  });
  return stdout;
}

async function defaultGitShowCommandAsync(): Promise<string> {
  if (!workingDirectoryIsInsideGitCheckout()) {
    throw new Error("The working directory is not inside a Git checkout");
  }
  return runGitProbeAsync(GIT_SHOW_ARGS);
}

// The request-path reader spawns all three probes concurrently, so each async
// default must check the checkout guard itself before spawning: the synchronous
// reader could rely on `show` running first, but a concurrent reader gives the
// guard no such ordering, and a non-checkout process must start zero git
// processes.
async function defaultGitStatusCommandAsync(): Promise<string> {
  if (!workingDirectoryIsInsideGitCheckout()) {
    throw new Error("The working directory is not inside a Git checkout");
  }
  return runGitProbeAsync(GIT_STATUS_ARGS);
}

async function defaultGitBranchCommandAsync(): Promise<string> {
  if (!workingDirectoryIsInsideGitCheckout()) {
    throw new Error("The working directory is not inside a Git checkout");
  }
  return runGitProbeAsync(GIT_BRANCH_ARGS);
}

function parseGitLocalChanges(output: string): ServerGitLocalChanges {
  let stagedFileCount = 0;
  let unstagedFileCount = 0;
  let untrackedFileCount = 0;

  for (const line of output.split(/\r?\n/)) {
    if (!line) continue;
    const indexStatus = line[0] ?? " ";
    const worktreeStatus = line[1] ?? " ";

    if (indexStatus === "?" && worktreeStatus === "?") {
      untrackedFileCount += 1;
      continue;
    }
    if (indexStatus !== " " && indexStatus !== "?") stagedFileCount += 1;
    if (worktreeStatus !== " " && worktreeStatus !== "?") unstagedFileCount += 1;
  }

  return {
    available: true,
    hasLocalChanges: stagedFileCount + unstagedFileCount + untrackedFileCount > 0,
    stagedFileCount,
    unstagedFileCount,
    untrackedFileCount,
  };
}

function getGitLocalChanges(gitStatusCommand: GitCommand): ServerGitLocalChanges {
  try {
    return parseGitLocalChanges(gitStatusCommand());
  } catch {
    return { available: false, unavailableReason: "git_status_unavailable" };
  }
}

async function getGitLocalChangesAsync(gitStatusCommand: AsyncGitCommand): Promise<ServerGitLocalChanges> {
  try {
    return parseGitLocalChanges(await gitStatusCommand());
  } catch {
    return { available: false, unavailableReason: "git_status_unavailable" };
  }
}

function parseGitInfo(
  output: string,
  branchName: string | null,
  localChanges: ServerGitLocalChanges,
): ServerGitInfo {
  const [fullSha = "", shortSha = "", subject = "", committedAt = ""] = output
    .trimEnd()
    .split("\n");
  const parsedFullSha = parseBuildCommit(fullSha);
  const committedAtTime = Date.parse(committedAt);

  if (!parsedFullSha || !SHORT_SHA_RE.test(shortSha)) {
    return { available: false, unavailableReason: "invalid_git_metadata" };
  }

  return {
    available: true,
    fullSha: parsedFullSha,
    shortSha,
    branchName,
    subject: subject.trim() || "No commit subject",
    committedAt: Number.isNaN(committedAtTime) ? null : new Date(committedAtTime).toISOString(),
    localChanges,
  };
}

function readGitInfo(
  gitCommand: GitCommand = defaultGitCommand,
  gitStatusCommand: GitCommand = defaultGitStatusCommand,
  gitBranchCommand: GitCommand = defaultGitBranchCommand,
  buildCommitCommand: BuildCommitCommand = readBuildCommit,
): ServerGitInfo {
  try {
    const output = gitCommand();
    const localChanges = getGitLocalChanges(gitStatusCommand);
    let branchName: string | null = null;
    try {
      branchName = gitBranchCommand().trim() || null;
    } catch {
      branchName = null;
    }
    return parseGitInfo(output, branchName, localChanges);
  } catch {
    return buildCommitFallbackGitInfo(buildCommitCommand);
  }
}

/** Sanitized fallback metadata: the deployment build commit, or nothing. */
function buildCommitFallbackGitInfo(buildCommitCommand: BuildCommitCommand): ServerGitInfo {
  const buildCommit = parseBuildCommit(buildCommitCommand());
  if (!buildCommit) {
    return { available: false, unavailableReason: "git_unavailable" };
  }

  return {
    available: true,
    fullSha: buildCommit,
    shortSha: buildCommit.slice(0, 7),
    branchName: null,
    subject: "Source build",
    committedAt: null,
    localChanges: {
      available: false,
      unavailableReason: "git_status_unavailable",
    },
  };
}

/**
 * Async mirror of {@link readGitInfo} with identical parse and fallback
 * semantics. The three probes are independent, so they spawn concurrently:
 * the refresh wall time is the slowest probe instead of the sum of all three.
 * Never rejects: every probe failure degrades to the sanitized build-commit
 * fallback, so concurrent callers can share one in-flight refresh promise
 * without needing rejection handling.
 */
async function readGitInfoAsync(
  gitCommand: AsyncGitCommand = defaultGitShowCommandAsync,
  gitStatusCommand: AsyncGitCommand = defaultGitStatusCommandAsync,
  gitBranchCommand: AsyncGitCommand = defaultGitBranchCommandAsync,
  buildCommitCommand: BuildCommitCommand = readBuildCommit,
): Promise<ServerGitInfo> {
  try {
    const [output, localChanges, branchName] = await Promise.all([
      gitCommand(),
      getGitLocalChangesAsync(gitStatusCommand),
      // A detached HEAD makes `symbolic-ref --quiet` exit non-zero; that is
      // "no branch", not a failed read (mirrors the synchronous reader).
      gitBranchCommand().then((value) => value.trim() || null).catch(() => null),
    ]);
    return parseGitInfo(output, branchName, localChanges);
  } catch {
    return buildCommitFallbackGitInfo(buildCommitCommand);
  }
}

export function createServerInfoSnapshot(
  opts: {
    now?: Date;
    gitCommand?: GitCommand;
    gitStatusCommand?: GitCommand;
    gitBranchCommand?: GitCommand;
    buildCommitCommand?: BuildCommitCommand;
  } = {},
): ServerInfoSnapshot {
  return {
    processStartedAt: (opts.now ?? new Date()).toISOString(),
    git: readGitInfo(
      opts.gitCommand,
      opts.gitStatusCommand,
      opts.gitBranchCommand,
      opts.buildCommitCommand,
    ),
  };
}

// processStartedAt is a true boot constant, but the running commit can change
// without the Node process restarting: a managed dev-server restart re-runs the
// code while keeping this module alive, so a commit captured once at boot goes
// stale. Re-read git HEAD on demand, throttled by a short TTL so frequent health
// polls don't spawn git on every request.
const GIT_INFO_CACHE_TTL_MS = 3000;
const processStartedAt = new Date().toISOString();
let gitInfoCache: { value: ServerGitInfo; expiresAt: number } | null = null;

// The request path must never run the synchronous probes: `execFileSync`
// blocks the Node event loop for the whole probe (the git spawns cost
// ~100-200 ms on this deployment), and /api/health shares the loop with every
// concurrent request — on a cold browser load the health poll fires together
// with the session and instance-settings reads that gate the company wave, so
// a blocking probe there stalls all of them behind it. The async reader below
// keeps the same cache and TTL but probes via `execFile`, and concurrent
// callers whose entry expired share a single in-flight refresh instead of
// spawning one probe per request.
let inFlightGitInfoRefresh: Promise<ServerGitInfo> | null = null;

function refreshGitInfoCache(
  now: number,
  gitCommand?: AsyncGitCommand,
  gitStatusCommand?: AsyncGitCommand,
  gitBranchCommand?: AsyncGitCommand,
  buildCommitCommand?: BuildCommitCommand,
): Promise<ServerGitInfo> {
  inFlightGitInfoRefresh ??= readGitInfoAsync(
    gitCommand,
    gitStatusCommand,
    gitBranchCommand,
    buildCommitCommand,
  ).then((value) => {
    // Same time base as the synchronous reader's expiry check: the TTL runs
    // from the moment the expired reader asked, not from probe completion.
    gitInfoCache = { value, expiresAt: now + GIT_INFO_CACHE_TTL_MS };
    return value;
  }).finally(() => {
    // Settle the slot so the next expired reader probes again; a newer probe
    // cannot exist while this one is in flight, so the clear never drops one.
    inFlightGitInfoRefresh = null;
  });
  return inFlightGitInfoRefresh;
}

// Lifecycle identity must not run the synchronous Git probes used by diagnostics.
export function getServerProcessStartedAt(): string {
  return processStartedAt;
}

export function getServerInfoSnapshot(
  opts: {
    now?: number;
    gitCommand?: GitCommand;
    gitStatusCommand?: GitCommand;
    gitBranchCommand?: GitCommand;
    buildCommitCommand?: BuildCommitCommand;
  } = {},
): ServerInfoSnapshot {
  const now = opts.now ?? Date.now();
  if (!gitInfoCache || now >= gitInfoCache.expiresAt) {
    gitInfoCache = {
      value: readGitInfo(
        opts.gitCommand,
        opts.gitStatusCommand,
        opts.gitBranchCommand,
        opts.buildCommitCommand,
      ),
      expiresAt: now + GIT_INFO_CACHE_TTL_MS,
    };
  }
  return { processStartedAt, git: gitInfoCache.value };
}

/**
 * Request-path snapshot reader. Same cache, TTL, and freshness contract as
 * the synchronous {@link getServerInfoSnapshot} — an expired entry is re-read
 * before the response is built, never served stale — but the git probe runs
 * asynchronously, so the request that triggers it waits without blocking the
 * event loop for anyone else. The synchronous reader remains for boot-time
 * wiring and tests that must not introduce an await.
 */
export async function getServerInfoSnapshotAsync(
  opts: {
    now?: number;
    gitCommand?: AsyncGitCommand;
    gitStatusCommand?: AsyncGitCommand;
    gitBranchCommand?: AsyncGitCommand;
    buildCommitCommand?: BuildCommitCommand;
  } = {},
): Promise<ServerInfoSnapshot> {
  const now = opts.now ?? Date.now();
  if (!gitInfoCache || now >= gitInfoCache.expiresAt) {
    await refreshGitInfoCache(
      now,
      opts.gitCommand,
      opts.gitStatusCommand,
      opts.gitBranchCommand,
      opts.buildCommitCommand,
    );
  }
  return { processStartedAt, git: gitInfoCache!.value };
}

export function resetServerInfoCacheForTests(): void {
  gitInfoCache = null;
  inFlightGitInfoRefresh = null;
}
