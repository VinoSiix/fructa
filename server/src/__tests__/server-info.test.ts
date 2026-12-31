import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createServerInfoSnapshot,
  getServerInfoSnapshot,
  getServerInfoSnapshotAsync,
  resetServerInfoCacheForTests,
} from "../server-info.js";

function gitCommandFor(shortSha: string, subject: string): () => string {
  return () =>
    [shortSha.padEnd(40, "0"), shortSha, subject, "2026-06-25T17:00:00-07:00"].join("\n");
}

function asyncGitCommandFor(shortSha: string, subject: string): () => Promise<string> {
  const output = gitCommandFor(shortSha, subject);
  return async () => output();
}

describe("server info snapshot", () => {
  it("captures process start time and git metadata", () => {
    const snapshot = createServerInfoSnapshot({
      now: new Date("2026-06-26T00:00:00.000Z"),
      gitCommand: () =>
        [
          "0123456789abcdef0123456789abcdef01234567",
          "0123456",
          "Add server info debug view",
          "2026-06-25T17:00:00-07:00",
        ].join("\n"),
      gitBranchCommand: () => "feature/server-info\n",
      gitStatusCommand: () => "",
    });

    expect(snapshot).toEqual({
      processStartedAt: "2026-06-26T00:00:00.000Z",
      git: {
        available: true,
        fullSha: "0123456789abcdef0123456789abcdef01234567",
        shortSha: "0123456",
        branchName: "feature/server-info",
        subject: "Add server info debug view",
        committedAt: "2026-06-26T00:00:00.000Z",
        localChanges: {
          available: true,
          hasLocalChanges: false,
          stagedFileCount: 0,
          unstagedFileCount: 0,
          untrackedFileCount: 0,
        },
      },
    });
  });

  it("summarizes local checkout changes without exposing file paths", () => {
    const snapshot = createServerInfoSnapshot({
      now: new Date("2026-06-26T00:00:00.000Z"),
      gitCommand: () =>
        [
          "0123456789abcdef0123456789abcdef01234567",
          "0123456",
          "Add server info debug view",
          "2026-06-25T17:00:00-07:00",
        ].join("\n"),
      gitStatusCommand: () =>
        [
          "M  packages/shared/src/types/server-info.ts",
          " M ui/src/components/SidebarServerInfo.tsx",
          "MM server/src/server-info.ts",
          "?? server/src/__tests__/server-info.test.ts",
        ].join("\n"),
    });

    expect(snapshot.git).toMatchObject({
      available: true,
      localChanges: {
        available: true,
        hasLocalChanges: true,
        stagedFileCount: 2,
        unstagedFileCount: 2,
        untrackedFileCount: 1,
      },
    });
  });

  it("keeps commit metadata available when git status is unavailable", () => {
    const snapshot = createServerInfoSnapshot({
      now: new Date("2026-06-26T00:00:00.000Z"),
      gitCommand: () =>
        [
          "0123456789abcdef0123456789abcdef01234567",
          "0123456",
          "Add server info debug view",
          "2026-06-25T17:00:00-07:00",
        ].join("\n"),
      gitStatusCommand: () => {
        throw new Error("status unavailable");
      },
    });

    expect(snapshot.git).toMatchObject({
      available: true,
      localChanges: {
        available: false,
        unavailableReason: "git_status_unavailable",
      },
    });
  });

  it("keeps commit metadata available when HEAD is detached", () => {
    const snapshot = createServerInfoSnapshot({
      now: new Date("2026-06-26T00:00:00.000Z"),
      gitCommand: () =>
        [
          "0123456789abcdef0123456789abcdef01234567",
          "0123456",
          "Add server info debug view",
          "2026-06-25T17:00:00-07:00",
        ].join("\n"),
      gitBranchCommand: () => {
        throw new Error("detached HEAD");
      },
      gitStatusCommand: () => "",
    });

    expect(snapshot.git).toMatchObject({
      available: true,
      branchName: null,
      shortSha: "0123456",
    });
  });

  it("uses sanitized fallback metadata when git is unavailable", () => {
    const snapshot = createServerInfoSnapshot({
      now: new Date("2026-06-26T00:00:00.000Z"),
      gitCommand: () => {
        throw new Error("fatal: not a git repository");
      },
      buildCommitCommand: () => null,
    });

    expect(snapshot).toEqual({
      processStartedAt: "2026-06-26T00:00:00.000Z",
      git: {
        available: false,
        unavailableReason: "git_unavailable",
      },
    });
  });

  it("uses deployment commit metadata when the runtime has no git directory", () => {
    const snapshot = createServerInfoSnapshot({
      now: new Date("2026-06-26T00:00:00.000Z"),
      gitCommand: () => {
        throw new Error("fatal: not a git repository");
      },
      buildCommitCommand: () => "0123456789abcdef0123456789abcdef01234567",
    });

    expect(snapshot).toEqual({
      processStartedAt: "2026-06-26T00:00:00.000Z",
      git: {
        available: true,
        fullSha: "0123456789abcdef0123456789abcdef01234567",
        shortSha: "0123456",
        branchName: null,
        subject: "Source build",
        committedAt: null,
        localChanges: {
          available: false,
          unavailableReason: "git_status_unavailable",
        },
      },
    });
  });
});

describe("getServerInfoSnapshot", () => {
  beforeEach(() => {
    resetServerInfoCacheForTests();
  });

  it("re-reads the running commit after the cache TTL expires", () => {
    const first = getServerInfoSnapshot({
      now: 0,
      gitCommand: gitCommandFor("aaaaaaa", "First boot"),
    });
    expect(first.git).toMatchObject({ shortSha: "aaaaaaa", subject: "First boot" });

    // Within the TTL window the cached commit is reused.
    const cached = getServerInfoSnapshot({
      now: 1000,
      gitCommand: gitCommandFor("bbbbbbb", "After restart"),
    });
    expect(cached.git).toMatchObject({ shortSha: "aaaaaaa", subject: "First boot" });

    // Past the TTL the new HEAD is picked up without a process restart.
    const refreshed = getServerInfoSnapshot({
      now: 3000,
      gitCommand: gitCommandFor("bbbbbbb", "After restart"),
    });
    expect(refreshed.git).toMatchObject({ shortSha: "bbbbbbb", subject: "After restart" });
  });

  it("keeps processStartedAt stable across refreshes", () => {
    const first = getServerInfoSnapshot({ now: 0, gitCommand: gitCommandFor("aaaaaaa", "a") });
    const second = getServerInfoSnapshot({ now: 5000, gitCommand: gitCommandFor("bbbbbbb", "b") });
    expect(second.processStartedAt).toBe(first.processStartedAt);
  });
});

describe("getServerInfoSnapshotAsync", () => {
  beforeEach(() => {
    resetServerInfoCacheForTests();
  });

  it("awaits an async git read when the cache is cold", async () => {
    const snapshot = await getServerInfoSnapshotAsync({
      now: 0,
      gitCommand: asyncGitCommandFor("aaaaaaa", "First boot"),
    });
    expect(snapshot.git).toMatchObject({ shortSha: "aaaaaaa", subject: "First boot" });
  });

  it("shares one in-flight probe across concurrent cold callers", async () => {
    let calls = 0;
    const gitCommand = async (): Promise<string> => {
      calls += 1;
      return gitCommandFor("ccccccc", "Single flight")();
    };
    const snapshots = await Promise.all(
      Array.from({ length: 5 }, () => getServerInfoSnapshotAsync({ now: 0, gitCommand })),
    );
    expect(calls).toBe(1);
    for (const snapshot of snapshots) {
      expect(snapshot.git).toMatchObject({ shortSha: "ccccccc", subject: "Single flight" });
    }
  });

  it("spawns the three git probes concurrently, not sequentially", async () => {
    // Deterministic stand-in for spawn latency: each probe waits a fake-timer
    // delay and records the fake time it completed at. A concurrent reader
    // schedules all three timers up front, so they all complete on the same
    // fake millisecond; a sequential reader re-schedules only after each
    // completion, so its probes complete one delay apart.
    vi.useFakeTimers();
    try {
      const PROBE_DELAY_MS = 40;
      const completedAt: number[] = [];
      const delayedProbe = (value: string) => async (): Promise<string> => {
        const { promise, resolve } = Promise.withResolvers<void>();
        setTimeout(() => {
          completedAt.push(Date.now());
          resolve();
        }, PROBE_DELAY_MS);
        await promise;
        return value;
      };
      const startedAt = Date.now();
      const pending = getServerInfoSnapshotAsync({
        now: 0,
        gitCommand: delayedProbe(gitCommandFor("eeeeeee", "Concurrent probes")()),
        gitStatusCommand: delayedProbe(""),
        gitBranchCommand: delayedProbe("main"),
      });
      // The extra advance only matters for a sequential regression: it gives
      // re-scheduled timers room to fire so the assertion below fails with a
      // clear timestamp diff instead of hanging on the pending read.
      await vi.advanceTimersByTimeAsync(3 * PROBE_DELAY_MS);
      const snapshot = await pending;
      expect(snapshot.git).toMatchObject({ shortSha: "eeeeeee", branchName: "main" });
      expect(completedAt).toEqual([
        startedAt + PROBE_DELAY_MS,
        startedAt + PROBE_DELAY_MS,
        startedAt + PROBE_DELAY_MS,
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("re-reads after the cache TTL expires and never serves the stale value", async () => {
    const first = await getServerInfoSnapshotAsync({
      now: 0,
      gitCommand: asyncGitCommandFor("aaaaaaa", "First boot"),
    });
    expect(first.git).toMatchObject({ shortSha: "aaaaaaa" });

    // Within the TTL window the cached commit is reused without a probe.
    const cached = await getServerInfoSnapshotAsync({
      now: 1000,
      gitCommand: asyncGitCommandFor("ddddddd", "Unused"),
    });
    expect(cached.git).toMatchObject({ shortSha: "aaaaaaa" });

    // Past the TTL the fresh HEAD is awaited before the response, so the
    // response never carries the expired entry's value.
    const refreshed = await getServerInfoSnapshotAsync({
      now: 3000,
      gitCommand: asyncGitCommandFor("bbbbbbb", "After restart"),
    });
    expect(refreshed.git).toMatchObject({ shortSha: "bbbbbbb", subject: "After restart" });
  });

  it("degrades to the sanitized build-commit fallback when the async probe fails", async () => {
    const snapshot = await getServerInfoSnapshotAsync({
      now: 0,
      gitCommand: async () => {
        throw new Error("git exploded");
      },
      buildCommitCommand: () => "0123456789abcdef0123456789abcdef01234567",
    });
    expect(snapshot.git).toEqual({
      available: true,
      fullSha: "0123456789abcdef0123456789abcdef01234567",
      shortSha: "0123456",
      branchName: null,
      subject: "Source build",
      committedAt: null,
      localChanges: {
        available: false,
        unavailableReason: "git_status_unavailable",
      },
    });
  });
});
