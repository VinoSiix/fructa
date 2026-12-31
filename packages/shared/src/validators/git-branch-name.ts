/**
 * Git branch-name validation — pure string guard mirroring git check-ref-format.
 *
 * Split out of issue.ts so startup surfaces that only need the branch guard
 * (and the issue validators' own workspace refines) do not drag the full
 * issue-validator chunk into their graph; issue.ts re-exports the symbol, so
 * deep-path and barrel consumers are unchanged.
 */

// Mirrors git check-ref-format for a single branch name. The runtime verifies
// the branch actually exists before attaching, so this only rejects values
// that could never be a branch (path escapes, option injection, ref syntax).
export function isValidExistingBranchName(value: string): boolean {
  if (value.length === 0 || value.length > 255) return false;
  if (value.startsWith("-") || value.startsWith("/") || value.startsWith("."))
    return false;
  if (value.endsWith("/") || value.endsWith(".") || value.endsWith(".lock"))
    return false;
  if (
    value.includes("..") ||
    value.includes("//") ||
    value.includes("@{") ||
    value.includes("/.")
  )
    return false;
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x20\x7f~^:?*[\\]/.test(value)) return false;
  return true;
}
