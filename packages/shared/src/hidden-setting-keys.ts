import { INSTANCE_FEATURE_KEYS } from "./feature-catalog.js";
import {
  EXPERIMENTAL_SETTINGS_WILDCARD,
  HIDEABLE_COMPANY_PAGES,
  HIDEABLE_COMPANY_SECTIONS,
  HIDEABLE_GENERAL_SECTIONS,
  HIDEABLE_INSTANCE_PAGES,
  HIDEABLE_WORKSPACE_SECTIONS,
  experimentalSettingKey,
  type HideableSettingKey,
} from "./settings-visibility.js";

// The aggregate and parser below consume the experimental feature catalog.
// The UI boot path needs only the `hidesXPage` helpers from
// settings-visibility.ts, so keeping the catalog-consuming registry in this
// separate module keeps the feature catalog out of the render-blocking entry
// chunk. Do not re-merge it into settings-visibility.ts.

/** Concrete setting keys; the parser also accepts the experimental wildcard and exceptions. */
export const HIDEABLE_SETTING_KEYS: readonly HideableSettingKey[] = [
  ...HIDEABLE_WORKSPACE_SECTIONS,
  ...HIDEABLE_INSTANCE_PAGES,
  ...HIDEABLE_COMPANY_PAGES,
  ...HIDEABLE_COMPANY_SECTIONS,
  ...HIDEABLE_GENERAL_SECTIONS,
  ...INSTANCE_FEATURE_KEYS.map(experimentalSettingKey),
];

export interface ParsedHiddenSettings {
  /** Concrete keys, deduplicated; wildcard-derived keys follow in catalog order. */
  hidden: HideableSettingKey[];
  /** Unrecognized entries, for the caller to warn about. */
  unknown: string[];
}

/**
 * Parse operator settings into concrete keys for both the UI and API.
 * `instance.experimental.*` hides every catalog control except entries such as
 * `!instance.experimental.enableEnvironments`. Exceptions only affect the
 * wildcard; an explicit hidden key or hidden parent page always wins.
 */
export function parseHiddenSettingsList(raw: string | undefined): ParsedHiddenSettings {
  const hidden: HideableSettingKey[] = [];
  const unknown: string[] = [];
  if (!raw) return { hidden, unknown };
  const known = new Set<string>(HIDEABLE_SETTING_KEYS);
  const seen = new Set<string>();
  const exceptions = new Set<string>();
  let hideExperimental = false;
  for (const part of raw.split(",")) {
    const key = part.trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (key === EXPERIMENTAL_SETTINGS_WILDCARD) {
      hideExperimental = true;
    } else if (key.startsWith("!instance.experimental.") && known.has(key.slice(1))) {
      exceptions.add(key.slice(1));
    } else if (known.has(key)) {
      hidden.push(key as HideableSettingKey);
    } else {
      unknown.push(key);
    }
  }
  if (hideExperimental) {
    for (const feature of INSTANCE_FEATURE_KEYS) {
      const key = experimentalSettingKey(feature);
      if (!exceptions.has(key) && !seen.has(key)) hidden.push(key);
    }
  }
  return { hidden, unknown };
}