import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ensureCodexSkillsInjected } from "@fructa/adapter-codex-local/server";

async function makeTempDir(prefix: string): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

async function createFructaRepoSkill(root: string, skillName: string) {
  await fs.mkdir(path.join(root, "server"), { recursive: true });
  await fs.mkdir(path.join(root, "packages", "adapter-utils"), { recursive: true });
  await fs.mkdir(path.join(root, "skills", skillName), { recursive: true });
  await fs.writeFile(path.join(root, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n", "utf8");
  await fs.writeFile(path.join(root, "package.json"), '{"name":"fructa"}\n', "utf8");
  await fs.writeFile(
    path.join(root, "skills", skillName, "SKILL.md"),
    `---\nname: ${skillName}\n---\n`,
    "utf8",
  );
}

async function createCustomSkill(root: string, skillName: string) {
  await fs.mkdir(path.join(root, "custom", skillName), { recursive: true });
  await fs.writeFile(
    path.join(root, "custom", skillName, "SKILL.md"),
    `---\nname: ${skillName}\n---\n`,
    "utf8",
  );
}

describe("codex local adapter skill injection", () => {
  const fructaKey = "fructa/fructa/fructa";
  const createAgentKey = "fructa/fructa/fructa-create-agent";
  const cleanupDirs = new Set<string>();

  afterEach(async () => {
    await Promise.all(Array.from(cleanupDirs).map((dir) => fs.rm(dir, { recursive: true, force: true })));
    cleanupDirs.clear();
  });

  it("repairs a Codex Fructa skill symlink that still points at another live checkout", async () => {
    const currentRepo = await makeTempDir("fructa-codex-current-");
    const oldRepo = await makeTempDir("fructa-codex-old-");
    const skillsHome = await makeTempDir("fructa-codex-home-");
    cleanupDirs.add(currentRepo);
    cleanupDirs.add(oldRepo);
    cleanupDirs.add(skillsHome);

    await createFructaRepoSkill(currentRepo, "fructa");
    await createFructaRepoSkill(currentRepo, "fructa-create-agent");
    await createFructaRepoSkill(oldRepo, "fructa");
    await fs.symlink(path.join(oldRepo, "skills", "fructa"), path.join(skillsHome, "fructa"));

    const logs: Array<{ stream: "stdout" | "stderr"; chunk: string }> = [];
    await ensureCodexSkillsInjected(
      async (stream, chunk) => {
        logs.push({ stream, chunk });
      },
      {
        skillsHome,
        skillsEntries: [
          {
            key: fructaKey,
            runtimeName: "fructa",
            source: path.join(currentRepo, "skills", "fructa"),
          },
          {
            key: createAgentKey,
            runtimeName: "fructa-create-agent",
            source: path.join(currentRepo, "skills", "fructa-create-agent"),
          },
        ],
      },
    );

    expect(await fs.realpath(path.join(skillsHome, "fructa"))).toBe(
      await fs.realpath(path.join(currentRepo, "skills", "fructa")),
    );
    expect(await fs.realpath(path.join(skillsHome, "fructa-create-agent"))).toBe(
      await fs.realpath(path.join(currentRepo, "skills", "fructa-create-agent")),
    );
    expect(logs).toContainEqual(
      expect.objectContaining({
        stream: "stdout",
        chunk: expect.stringContaining('Repaired Codex skill "fructa"'),
      }),
    );
    expect(logs).toContainEqual(
      expect.objectContaining({
        stream: "stdout",
        chunk: expect.stringContaining('Injected Codex skill "fructa-create-agent"'),
      }),
    );
  });

  it("preserves a custom Codex skill symlink outside Fructa repo checkouts", async () => {
    const currentRepo = await makeTempDir("fructa-codex-current-");
    const customRoot = await makeTempDir("fructa-codex-custom-");
    const skillsHome = await makeTempDir("fructa-codex-home-");
    cleanupDirs.add(currentRepo);
    cleanupDirs.add(customRoot);
    cleanupDirs.add(skillsHome);

    await createFructaRepoSkill(currentRepo, "fructa");
    await createCustomSkill(customRoot, "fructa");
    await fs.symlink(path.join(customRoot, "custom", "fructa"), path.join(skillsHome, "fructa"));

    await ensureCodexSkillsInjected(async () => {}, {
      skillsHome,
      skillsEntries: [{
        key: fructaKey,
        runtimeName: "fructa",
        source: path.join(currentRepo, "skills", "fructa"),
      }],
    });

    expect(await fs.realpath(path.join(skillsHome, "fructa"))).toBe(
      await fs.realpath(path.join(customRoot, "custom", "fructa")),
    );
  });

  it("prunes broken symlinks for unavailable Fructa repo skills before Codex starts", async () => {
    const currentRepo = await makeTempDir("fructa-codex-current-");
    const oldRepo = await makeTempDir("fructa-codex-old-");
    const skillsHome = await makeTempDir("fructa-codex-home-");
    cleanupDirs.add(currentRepo);
    cleanupDirs.add(oldRepo);
    cleanupDirs.add(skillsHome);

    await createFructaRepoSkill(currentRepo, "fructa");
    await createFructaRepoSkill(oldRepo, "agent-browser");
    const staleTarget = path.join(oldRepo, "skills", "agent-browser");
    await fs.symlink(staleTarget, path.join(skillsHome, "agent-browser"));
    await fs.rm(staleTarget, { recursive: true, force: true });

    const logs: Array<{ stream: "stdout" | "stderr"; chunk: string }> = [];
    await ensureCodexSkillsInjected(
      async (stream, chunk) => {
        logs.push({ stream, chunk });
      },
      {
        skillsHome,
        skillsEntries: [{
          key: fructaKey,
          runtimeName: "fructa",
          source: path.join(currentRepo, "skills", "fructa"),
        }],
      },
    );

    await expect(fs.lstat(path.join(skillsHome, "agent-browser"))).rejects.toMatchObject({
      code: "ENOENT",
    });
    expect(logs).toContainEqual(
      expect.objectContaining({
        stream: "stdout",
        chunk: expect.stringContaining('Removed stale Codex skill "agent-browser"'),
      }),
    );
  });

  it("preserves other live Fructa skill symlinks in the shared workspace skill directory", async () => {
    const currentRepo = await makeTempDir("fructa-codex-current-");
    const skillsHome = await makeTempDir("fructa-codex-home-");
    cleanupDirs.add(currentRepo);
    cleanupDirs.add(skillsHome);

    await createFructaRepoSkill(currentRepo, "fructa");
    await createFructaRepoSkill(currentRepo, "agent-browser");
    await fs.symlink(
      path.join(currentRepo, "skills", "agent-browser"),
      path.join(skillsHome, "agent-browser"),
    );

    await ensureCodexSkillsInjected(async () => {}, {
      skillsHome,
      skillsEntries: [{
        key: fructaKey,
        runtimeName: "fructa",
        source: path.join(currentRepo, "skills", "fructa"),
      }],
    });

    expect((await fs.lstat(path.join(skillsHome, "fructa"))).isSymbolicLink()).toBe(true);
    expect((await fs.lstat(path.join(skillsHome, "agent-browser"))).isSymbolicLink()).toBe(true);
    expect(await fs.realpath(path.join(skillsHome, "agent-browser"))).toBe(
      await fs.realpath(path.join(currentRepo, "skills", "agent-browser")),
    );
  });
});
