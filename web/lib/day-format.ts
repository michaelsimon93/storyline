/** "2026-12-07" -> "MON, DEC 7". The storyline day is already a calendar date (the database decides it, 03:00 ET rollover), so it is read as a plain date with no timezone shift. */
export function formatDay(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  const text = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(d);
  return text.toUpperCase();
}

/** A timestamp -> "Nov 14", in ET, so a profile made late in the evening ET isn't shown as the next day (STO-184). */
export function formatSince(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" }).format(d);
}
