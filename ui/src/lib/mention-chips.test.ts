// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { appearanceForPalette, legacyAgentAppearance } from "@fructa/shared";
import { fructaCrewHeadUrl } from "./fructa-crew";
import { applyMentionChipDecoration, clearMentionChipDecoration, mentionChipInlineStyle, parseMentionChipHref } from "./mention-chips";

const settings = vi.hoisted(() => ({ uiRefresh: false }));
vi.mock("@/lib/ui-refresh", () => settings);

describe("agent mention avatars", () => {
  it("leaves an unchanged chip alone during typing", () => {
    const anchor = document.createElement("a");
    const mention = { kind: "agent", agentId: "agent", icon: null } as const;
    const observer = new MutationObserver(() => {});
    observer.observe(anchor, { attributes: true });
    applyMentionChipDecoration(anchor, mention);
    expect(observer.takeRecords().length).toBeGreaterThan(0);
    applyMentionChipDecoration(anchor, { ...mention });
    expect(observer.takeRecords()).toHaveLength(0);
    observer.disconnect();
  });

  it("uses the Fructa crew sprite for preset agents and leaves uploads unflipped", () => {
    settings.uiRefresh = true;
    try {
      const anchor = document.createElement("a");
      const appearance = appearanceForPalette("electric-grove");
      const mention = { kind: "agent", agentId: "agent", icon: null } as const;
      applyMentionChipDecoration(anchor, { ...mention, appearance });
      // Chip avatars render at size 16 idle: staticAgentAvatar's documented
      // small-idle rule resolves them to the crew head crop, not the full-body
      // state sprite (fructaCrewHeadUrl: "dense rows, chips and mentions").
      expect(anchor.style.getPropertyValue("--fructa-mention-avatar-image")).toBe(`url("${fructaCrewHeadUrl(appearance)}")`);
      expect(anchor.style.getPropertyValue("--fructa-mention-avatar-transform")).toBe("");
      applyMentionChipDecoration(anchor, {
        ...mention, appearance: { ...appearance, customAvatarAssetId: "22222222-2222-4222-8222-222222222222" },
      });
      expect(anchor.style.getPropertyValue("--fructa-mention-avatar-transform")).toBe("");
    } finally {
      settings.uiRefresh = false;
    }
  });

  it("uses the agent's selected appearance instead of the saved legacy icon", () => {
    const appearance = appearanceForPalette("electric-grove");
    const style = mentionChipInlineStyle({ kind: "agent", agentId: "agent", icon: "code", appearance });
    expect(style).toEqual({ "--fructa-mention-avatar-image": `url("${fructaCrewHeadUrl(appearance)}")` });
  });

  it("keeps old icon-bearing mentions readable with the agent's stable default avatar", () => {
    const parsed = parseMentionChipHref("agent://agent-old?icon=crown");
    expect(parsed?.kind).toBe("agent");
    expect(mentionChipInlineStyle(parsed!)).toEqual({
      "--fructa-mention-avatar-image": `url("${fructaCrewHeadUrl(legacyAgentAppearance("agent-old"))}")`,
    });
  });

  it("clears the avatar and any old icon decoration when an anchor stops being a mention", () => {
    const anchor = document.createElement("a");
    anchor.style.setProperty("--fructa-mention-icon-mask", "old-icon");
    applyMentionChipDecoration(anchor, { kind: "agent", agentId: "agent", icon: "code" });
    expect(anchor.style.getPropertyValue("--fructa-mention-icon-mask")).toBe("");
    expect(anchor.style.getPropertyValue("--fructa-mention-avatar-image")).toContain("/avatarsfructa/");
    clearMentionChipDecoration(anchor);
    expect(anchor.hasAttribute("data-mention-kind")).toBe(false);
    expect(anchor.style.getPropertyValue("--fructa-mention-avatar-image")).toBe("");
  });
});
