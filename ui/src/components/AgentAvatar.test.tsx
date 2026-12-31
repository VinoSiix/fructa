// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { agentAvatarUrl, appearanceForPalette } from "@fructa/shared";
import { expect, it, vi } from "vitest";
import { fructaCrewAvatarUrl, fructaCrewHeadUrl } from "@/lib/fructa-crew";
import { AgentAvatar, type AgentAvatarProps } from "./AgentAvatar";

const settings = vi.hoisted(() => ({ uiRefresh: false }));
vi.mock("@/lib/ui-refresh", () => settings);

it("uses the Fructa crew sprite for preset appearances", () => {
  const appearance = appearanceForPalette("violet-ember");
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(<AgentAvatar appearance={appearance} size={24} />);
  const image = container.querySelector("img")!;

  expect(image.getAttribute("src")).toBe(fructaCrewHeadUrl(appearance));
  expect(image.getAttribute("srcset")).toBeNull();
  expect(image.getAttribute("decoding")).toBe("sync");
  expect(image.style.transform).toBe("");
  expect(container.querySelector('[data-fructa-pose="rest"]')).not.toBeNull();
});

it("requests sized 1x and 2x thumbnail URLs for custom avatar assets", () => {
  const custom = {
    ...appearanceForPalette("violet-ember"),
    customAvatarAssetId: "22222222-2222-4222-8222-222222222222",
  };
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(<AgentAvatar appearance={custom} size={24} />);
  const image = container.querySelector("img")!;

  expect(image.getAttribute("src")).toBe("/api/assets/22222222-2222-4222-8222-222222222222/content?size=32");
  expect(image.srcset).toBe(
    "/api/assets/22222222-2222-4222-8222-222222222222/content?size=32 1x, /api/assets/22222222-2222-4222-8222-222222222222/content?size=48 2x",
  );
  expect(image.getAttribute("decoding")).toBe("async");
});

it("eagerly loads repeat mounts only after the shared crew sprite has loaded", () => {
  const appearance = appearanceForPalette("cherry-pop");
  const custom = { ...appearance, customAvatarAssetId: "22222222-2222-4222-8222-222222222222" };
  const container = document.createElement("div");
  const root = createRoot(container);
  let key = 0;
  function mount(props: AgentAvatarProps) {
    flushSync(() => root.render(<AgentAvatar key={++key} {...props} />));
    return container.querySelector("img")!;
  }

  try {
    const preset = { appearance, size: 32 } as const;
    const first = mount(preset);
    expect(first.getAttribute("loading")).toBe("lazy");
    first.dispatchEvent(new Event("load"));
    expect(mount(preset).getAttribute("loading")).toBe("eager");
    expect(mount({ appearance, size: 24 }).getAttribute("loading")).toBe("eager");
    mount({ appearance: custom }).dispatchEvent(new Event("load"));
    expect(mount({ appearance: custom }).getAttribute("loading")).toBe("lazy");
  } finally {
    root.unmount();
  }
});

it("resolves each runtime state to its crew drawing and keeps uploads intact", () => {
  const appearance = appearanceForPalette("lime-lagoon");
  const agent = { id: "agent", appearance };
  const custom = { ...appearance, customAvatarAssetId: "22222222-2222-4222-8222-222222222222" };
  const container = document.createElement("div");
  settings.uiRefresh = true;
  try {
    container.innerHTML = renderToStaticMarkup(<>
      <AgentAvatar agent={agent} size={16} label="Designer" />
      <AgentAvatar appearance={appearance} size={32} />
      <AgentAvatar appearance={custom} size={20} />
      <AgentAvatar agent={agent} pose="working" size={64} muted />
      <AgentAvatar agent={agent} view="front" size={24} />
    </>);
    const images = container.querySelectorAll("img");
    expect(images).toHaveLength(5);
    expect(Array.from(images, image => image.style.transform)).toEqual(["", "", "", "", ""]);
    expect(images[0].closest('[role="img"]')?.getAttribute("aria-label")).toBe("Designer");
    expect(images[0].width).toBe(16);
    for (const image of [images[0], images[1]]) {
      expect(image.getAttribute("src")).toBe(fructaCrewHeadUrl(appearance));
      expect(image.getAttribute("srcset")).toBeNull();
    }
    expect(images[2].getAttribute("src")).toBe(agentAvatarUrl(custom, 20));
    expect(images[3].getAttribute("src")).toBe(fructaCrewAvatarUrl(appearance, "working"));
    expect(images[3].closest("[data-fructa-muted]")).not.toBeNull();
    expect(images[4].getAttribute("src")).toBe(fructaCrewHeadUrl(appearance));
    expect(images[4].closest("[data-fructa-avatar]")?.getAttribute("data-fructa-avatar")).toBe("head");
  } finally {
    settings.uiRefresh = false;
  }
});
