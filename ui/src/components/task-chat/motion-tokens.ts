/**
 * Runtime motion-token helpers for chat surfaces: read the shipped `--motion-*` CSS
 * custom property values at runtime. The dev tweak panel's token catalog lives in
 * motion-token-catalog.ts — every chat route imports this module for these two helpers,
 * so the ~10 KB catalog must not ride along in the same chunk (loop pass 28).
 */
/** Parse a CSS time value ("240ms" / "1.6s") to milliseconds. */
export function parseCssTimeMs(value: string): number {
  const v = value.trim();
  if (v.endsWith("ms")) return parseFloat(v);
  if (v.endsWith("s")) return parseFloat(v) * 1000;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

export function motionTokenMs(name: string): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name);
  const ms = parseCssTimeMs(raw);
  return Number.isFinite(ms) ? ms : 0;
}
