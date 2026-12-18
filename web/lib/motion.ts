// Motion durations live in tokens.css (design.md §2); components read them at run time so there's one source.

/** A CSS time token ("700ms", "0.7s") in ms, or 0 when it's missing (tests, where tokens.css isn't loaded). */
export function tokenMs(name: string): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const ms = raw.endsWith("ms") ? parseFloat(raw) : raw.endsWith("s") ? parseFloat(raw) * 1000 : NaN;
  return ms > 0 ? ms : 0;
}

/** The user asked for less motion. */
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}
