import type { ComponentType } from "react";
import { AdapterMark } from "../AdapterMark";

/**
 * Full-colour brand marks for the sources this step offers.
 *
 * Delegates to the shared AdapterMark registry so the tiles use the same real
 * brand artwork as the rest of the app, with the registry icon as fallback.
 */
/**
 * Monochrome marks ship as a light-on-dark and a dark-on-light variant. Both
 * are rendered and CSS shows the one that matches the theme
 * (`.model-source-mark-*`), so OpenAI, Grok and the other monochrome logos stay
 * visible in light mode instead of disappearing into the light tile.
 */
const BRAND_MARKS: Record<string, { dark: string; light: string }> = {
  codex_local: { dark: "/brands/apps/openai-dark.svg", light: "/brands/apps/openai.svg" },
  copilot_runtime: { dark: "/brands/apps/github-copilot-dark.svg", light: "/brands/apps/github-copilot.svg" },
  grok_local: { dark: "/brands/adapters/grok-dark.svg", light: "/brands/adapters/grok.svg" },
  grok_bot: { dark: "/brands/adapters/grok-dark.svg", light: "/brands/adapters/grok.svg" },
  hermes_local: { dark: "/brands/adapters/hermesagent-dark.svg", light: "/brands/adapters/hermesagent.svg" },
  hermes_gateway: { dark: "/brands/adapters/hermesagent-dark.svg", light: "/brands/adapters/hermesagent.svg" },
  pi_local: { dark: "/brands/adapters/pi-dark.svg", light: "/brands/adapters/pi.svg" },
  kimi_local: { dark: "/brands/adapters/kimi-color.svg", light: "/brands/adapters/kimi-color-light.svg" },
  kimi_runtime: { dark: "/brands/adapters/kimi-color.svg", light: "/brands/adapters/kimi-color-light.svg" },
  opencode_local: { dark: "/brands/opencode-logo-dark-square.svg", light: "/brands/opencode-logo-light-square.svg" },
};

export function ModelSourceMark({
  type,
  Fallback: _Fallback,
}: {
  type: string;
  Fallback?: ComponentType<{ className?: string }>;
}) {
  const mark = BRAND_MARKS[type];
  if (mark) {
    return (
      <span className="relative block size-full shrink-0">
        <img src={mark.dark} alt="" className="model-source-mark-dark size-full object-contain" />
        <img src={mark.light} alt="" className="model-source-mark-light absolute inset-0 size-full object-contain" />
      </span>
    );
  }
  return <AdapterMark type={type} className="size-full" />;
}
