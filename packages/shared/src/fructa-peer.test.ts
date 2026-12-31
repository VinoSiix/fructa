import { describe, expect, it } from "vitest";
import { connectionAgentInstructionsSchema } from "./connection-instructions.js";
import { isSameFructaInstance, fructaPeerAgentInstructions, fructaPeerFromMcpUrl, fructaPeerInstructionTemplate } from "./fructa-peer.js";

describe("fructaPeerFromMcpUrl", () => {
  it.each([
    ["https://acme.fructa.app/mcp/fructa", "acme", "acme Fructa"],
    ["https://fructa.staging.fructa.app/mcp/fructa/", "staging", "staging Fructa"],
    ["https://pc.example.com/mcp/fructa", "pc", "pc Fructa"],
    ["https://example.com/mcp/fructa", "example", "example Fructa"],
    ["http://localhost:3101/mcp/fructa", "localhost-3101", "localhost-3101 Fructa"],
    ["http://127.0.0.1:3101/mcp/fructa", "127-0-0-1-3101", "127-0-0-1-3101 Fructa"],
    ["https://fructa.app/mcp/fructa", "fructa", "Fructa fructa.app"],
  ])("names %s after the instance it reaches", (url, label, name) => {
    expect(fructaPeerFromMcpUrl(url)).toMatchObject({ label, name });
  });

  it("derives a tool prefix from the address, with the distinctive part first", () => {
    expect(fructaPeerFromMcpUrl("https://acme.fructa.app/mcp/fructa")?.toolNamespace).toBe("acme-fructa");
    expect(fructaPeerFromMcpUrl("https://fructa.app/mcp/fructa")?.toolNamespace).toBe("fructa");
  });

  it.each([
    "https://acme.fructa.app/mcp",
    "https://acme.fructa.app/mcp/fructa/extra",
    "https://mcp.example.com/sse",
    "ftp://acme.fructa.app/mcp/fructa",
    "not a url",
    "",
    null,
  ])("ignores %s", (url) => {
    expect(fructaPeerFromMcpUrl(url)).toBeNull();
  });
});

describe("isSameFructaInstance", () => {
  const peer = (url: string) => fructaPeerFromMcpUrl(url)!;

  it("matches the instance's own public origin", () => {
    expect(isSameFructaInstance(peer("https://acme.fructa.app/mcp/fructa"), [null, "https://acme.fructa.app"])).toBe(true);
  });

  it("treats loopback hostnames on the same port as the same instance", () => {
    expect(isSameFructaInstance(peer("http://127.0.0.1:3100/mcp/fructa"), ["http://localhost:3100"])).toBe(true);
  });

  it("keeps another local instance on a different port distinct", () => {
    expect(isSameFructaInstance(peer("http://localhost:3101/mcp/fructa"), ["http://localhost:3100"])).toBe(false);
  });

  it("keeps another hosted instance distinct", () => {
    expect(isSameFructaInstance(peer("https://bob.fructa.app/mcp/fructa"), ["https://acme.fructa.app", "not a url"])).toBe(false);
  });
});

describe("fructaPeerAgentInstructions", () => {
  it("names the other instance, steers own work back home, and fits the instruction limits", () => {
    const instructions = fructaPeerAgentInstructions(peer());
    expect(connectionAgentInstructionsSchema.parse(instructions)).toEqual(instructions);
    expect(instructions.enabled).toBe(true);
    expect(instructions.template).toEqual({ id: "fructa.peer", version: 1 });
    expect(instructions.text).toBe(fructaPeerInstructionTemplate(peer()).text);
    expect(instructions.text).toContain("https://acme.fructa.app");
    expect(instructions.text).toContain("not the Fructa you work in");
    expect(instructions.text).toContain("keep using your own Fructa tools");
  });

  function peer() {
    return fructaPeerFromMcpUrl("https://acme.fructa.app/mcp/fructa")!;
  }
});
