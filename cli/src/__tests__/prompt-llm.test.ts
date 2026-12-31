import { beforeEach, describe, expect, it, vi } from "vitest";
import * as p from "@clack/prompts";
import { promptLlm } from "../prompts/llm.js";
import { llmCheck } from "../checks/llm-check.js";
import type { FructaConfig } from "../config/schema.js";

vi.mock("@clack/prompts", () => ({
  confirm: vi.fn(),
  select: vi.fn(),
  password: vi.fn(),
  isCancel: vi.fn(() => false),
  cancel: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(p.confirm).mockReset();
  vi.mocked(p.select).mockReset();
  vi.mocked(p.password).mockReset();
});

describe("promptLlm", () => {
  it("selects the local harness path without asking for an API key", async () => {
    vi.mocked(p.confirm).mockResolvedValue(true);
    vi.mocked(p.select).mockResolvedValue("local");

    await expect(promptLlm()).resolves.toEqual({ provider: "local" });
    expect(p.password).not.toHaveBeenCalled();
  });

  it("keeps cloud key entry available for Claude and OpenAI", async () => {
    vi.mocked(p.confirm).mockResolvedValue(true);
    vi.mocked(p.select).mockResolvedValue("claude");
    vi.mocked(p.password).mockResolvedValue("sk-ant-test");

    await expect(promptLlm()).resolves.toEqual({ provider: "claude", apiKey: "sk-ant-test" });
  });

  it("returns undefined when the provider is skipped", async () => {
    vi.mocked(p.confirm).mockResolvedValue(false);

    await expect(promptLlm()).resolves.toBeUndefined();
    expect(p.select).not.toHaveBeenCalled();
  });
});

describe("llmCheck", () => {
  it("passes local provider choices without network access", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const config = {
      llm: { provider: "local" },
    } as unknown as FructaConfig;

    await expect(llmCheck(config)).resolves.toMatchObject({
      name: "LLM provider",
      status: "pass",
      message: "Using local harnesses / CLI logins (no API key needed)",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
