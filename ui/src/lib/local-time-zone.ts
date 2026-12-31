/**
 * The browser's resolved IANA time zone, falling back to "UTC" when `Intl` is
 * unavailable. A shared home so surfaces that only need the zone (routine and
 * automation interaction cards) do not import it from the routine dialog and
 * pull that whole chunk into every page that renders an interaction card.
 */
export function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}