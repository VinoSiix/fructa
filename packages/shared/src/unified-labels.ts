import {
  isReservedKvLabelKey,
  isValidKvLabelKey,
  parseLabelFilterExpr,
} from "./headless/labels.js";
import type { IssueLabel } from "./types/issue.js";

import { resolveAsanaLabelSwatch } from "./label-colors.js";
import type { AsanaLabelSwatch, AsanaLabelSwatchId } from "./label-colors.js";

export {
  ASANA_LABEL_SWATCHES,
  resolveAsanaLabelSwatch,
  resolveLabelColorHex,
} from "./label-colors.js";
export type { AsanaLabelSwatch, AsanaLabelSwatchId } from "./label-colors.js";

export function normalizeLabelNameToKvKey(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, "-")
    .replace(/^[^a-z0-9]+/, "")
    .replace(/-+$/g, "");
  let candidate = (cleaned || "label").slice(0, 64);
  if (isReservedKvLabelKey(candidate)) {
    candidate = `tag-${candidate.slice("fructa.".length)}`.slice(0, 64);
  }
  if (!isValidKvLabelKey(candidate)) {
    return "label";
  }
  return candidate;
}

export function effectiveLabelCatalogKey(
  label: Pick<IssueLabel, "name"> & { labelKey?: string | null },
): string {
  if (label.labelKey && isValidKvLabelKey(label.labelKey)) {
    return label.labelKey;
  }
  return normalizeLabelNameToKvKey(label.name);
}

/**
 * Merges legacy relational `issue_labels` into `issues.kv_labels`.
 * Rule: if an issue has both a legacy tag and a `kv_labels` entry for the same key,
 * any existing non-empty `kv_labels` value wins over the empty-string tag (`""`).
 */
export function mergeLegacyLabelsIntoKvLabels(
  kvLabels: Record<string, string> | null | undefined,
  legacyLabels: ReadonlyArray<
    Pick<IssueLabel, "name"> & { labelKey?: string | null; labelValue?: string | null }
  >,
): Record<string, string> {
  const base = kvLabels ?? {};
  if (legacyLabels.length === 0) return { ...base };

  const merged: Record<string, string> = {};
  for (const label of legacyLabels) {
    if (label.labelValue != null && label.labelValue !== "") continue;
    const key = effectiveLabelCatalogKey(label);
    const existingVal = Object.prototype.hasOwnProperty.call(base, key)
      ? base[key]
      : undefined;
    if (existingVal !== undefined && existingVal !== "") {
      continue;
    }
    merged[key] = "";
  }
  for (const [k, v] of Object.entries(base)) {
    merged[k] = v;
  }
  return merged;
}

/**
 * Extracts headless/CLI `tagLabels` (`value === ""` non-reserved keys) from unified `kvLabels`.
 */
export function extractTagLabelsFromKvLabels(
  kvLabels: Record<string, string> | null | undefined,
  legacyTagNames?: readonly string[],
): string[] {
  const merged = legacyTagNames?.length
    ? mergeLegacyLabelsIntoKvLabels(
        kvLabels,
        legacyTagNames.map((name) => ({ name })),
      )
    : (kvLabels ?? {});

  const out: string[] = [];
  for (const [key, value] of Object.entries(merged)) {
    if (!isReservedKvLabelKey(key) && value === "") {
      out.push(key);
    }
  }
  return out.sort();
}

/**
 * Projects REST `issue.labels` and `issue.labelIds` (tag catalog rows matching empty-string keys
 * in `kvLabels`, merged with any direct legacy `issue_labels` rows not overridden by a valued KV entry).
 */
export function projectIssueTagLabelsFromCatalog<T extends IssueLabel>(
  kvLabels: Record<string, string> | null | undefined,
  companyCatalog: readonly T[],
  legacyAttachedLabels: readonly T[] = [],
): T[] {
  const effectiveKv = mergeLegacyLabelsIntoKvLabels(kvLabels, legacyAttachedLabels);
  const byId = new Map<string, T>();

  // Preserve direct legacy label rows first when their key still resolves to a tag (`""`).
  for (const legacy of legacyAttachedLabels) {
    if (legacy.labelValue != null && legacy.labelValue !== "") continue;
    const key = effectiveLabelCatalogKey(legacy);
    if (effectiveKv[key] === "") {
      byId.set(legacy.id, legacy);
    }
  }

  // Match any empty-string tag in `kvLabels` against tag rows in the company catalog.
  const catalogTagByKey = new Map<string, T>();
  for (const entry of companyCatalog) {
    if (entry.labelValue != null && entry.labelValue !== "") continue;
    const key = effectiveLabelCatalogKey(entry);
    if (!catalogTagByKey.has(key)) {
      catalogTagByKey.set(key, entry);
    }
  }

  for (const [key, value] of Object.entries(effectiveKv)) {
    if (value !== "" || isReservedKvLabelKey(key)) continue;
    const match = catalogTagByKey.get(key);
    if (match && !byId.has(match.id)) {
      byId.set(match.id, match);
    }
  }

  return Array.from(byId.values());
}

export interface UnifiedLabelCatalogIndex {
  byKey: Map<string, IssueLabel>;
  byKeyValue: Map<string, IssueLabel>;
}

/**
 * Builds an O(1) lookup index over a company's label catalog so repeated pill/picker
 * renders never scan the catalog array inside a loop.
 */
export function buildUnifiedLabelCatalogIndex(
  catalog: readonly IssueLabel[],
): UnifiedLabelCatalogIndex {
  const byKey = new Map<string, IssueLabel>();
  const byKeyValue = new Map<string, IssueLabel>();

  for (const entry of catalog) {
    const entryKey = effectiveLabelCatalogKey(entry);
    const entryVal = entry.labelValue ?? null;
    if (entryVal === null || entryVal === "") {
      if (!byKey.has(entryKey)) byKey.set(entryKey, entry);
    } else {
      const compositeKey = `${entryKey}\0${entryVal}`;
      if (!byKeyValue.has(compositeKey)) byKeyValue.set(compositeKey, entry);
    }
  }

  return { byKey, byKeyValue };
}

export function resolveUnifiedLabelVisualFromIndex(
  index: UnifiedLabelCatalogIndex,
  key: string,
  value: string,
): {
  swatch: AsanaLabelSwatch | null;
  swatchId: AsanaLabelSwatchId;
  displayName: string;
  exactCatalogEntry?: IssueLabel;
  keyCatalogEntry?: IssueLabel;
} {
  const keyCatalogEntry = index.byKey.get(key);
  const exactCatalogEntry =
    value === "" ? keyCatalogEntry : index.byKeyValue.get(`${key}\0${value}`);

  const chosenColor = exactCatalogEntry?.color ?? keyCatalogEntry?.color ?? null;
  const swatch = resolveAsanaLabelSwatch(chosenColor);

  let displayName: string;
  if (value === "") {
    displayName = exactCatalogEntry?.name || keyCatalogEntry?.name || key;
  } else {
    const exactName = exactCatalogEntry?.name;
    const defaultKvName = `${key}=${value}`;
    displayName =
      exactName && exactName !== defaultKvName ? exactName : value;
  }

  return {
    swatch,
    swatchId: swatch?.id ?? "none",
    displayName,
    exactCatalogEntry,
    keyCatalogEntry,
  };
}

/**
 * Resolves the visual style (Asana swatch + human display name + matched catalog entry)
 * for any `(key, value)` pair in `kvLabels` using the company's `IssueLabel[]` catalog.
 */
export function resolveUnifiedLabelVisual(
  catalog: readonly IssueLabel[],
  key: string,
  value: string,
): {
  swatch: AsanaLabelSwatch | null;
  swatchId: AsanaLabelSwatchId;
  displayName: string;
  exactCatalogEntry?: IssueLabel;
  keyCatalogEntry?: IssueLabel;
} {
  return resolveUnifiedLabelVisualFromIndex(
    buildUnifiedLabelCatalogIndex(catalog),
    key,
    value,
  );
}

/**
 * Evaluates either a label catalog UUID (`labelId`) or a KV filter expression
 * (`key`, `key=val`, `key=a|b`) against an issue's unified `kvLabels`.
 */
export function matchesUnifiedIssueLabelFilter(
  issue: {
    kvLabels?: Record<string, string> | null;
    labelIds?: readonly string[] | null;
    labels?: readonly IssueLabel[] | null;
  },
  filterToken: string,
  catalogById?: ReadonlyMap<string, IssueLabel>,
): boolean {
  const trimmed = filterToken.trim();
  if (!trimmed) return true;

  const effectiveKv = mergeLegacyLabelsIntoKvLabels(
    issue.kvLabels,
    issue.labels ?? [],
  );

  // 1. Check if `filterToken` is a catalog label ID.
  const catalogEntry = catalogById?.get(trimmed);
  if (catalogEntry) {
    const key = effectiveLabelCatalogKey(catalogEntry);
    if (catalogEntry.labelValue != null && catalogEntry.labelValue !== "") {
      return effectiveKv[key] === catalogEntry.labelValue;
    }
    return (
      Object.prototype.hasOwnProperty.call(effectiveKv, key) ||
      Boolean(issue.labelIds?.includes(trimmed))
    );
  }

  if (issue.labelIds?.includes(trimmed)) {
    return true;
  }

  // 2. Otherwise evaluate as a channel/KV filter expression (`key`, `key=val`, `key=a|b`).
  try {
    const parsed = parseLabelFilterExpr(trimmed);
    switch (parsed.kind) {
      case "exists":
        return Object.prototype.hasOwnProperty.call(effectiveKv, parsed.key);
      case "equals":
        return effectiveKv[parsed.key] === parsed.value;
      case "in":
        return (
          effectiveKv[parsed.key] !== undefined &&
          parsed.values.includes(effectiveKv[parsed.key]!)
        );
    }
  } catch {
    return false;
  }
}
