// Why: the three v1 tabs, labelled per docs/design.md §5 (the ticket used Cards / My Picks / Leaderboard).
// Each tab is a real route, so it has a URL and survives refresh (STO-15). `title` is the screen title the
// header shows on the left of its row (design.md §6, STO-172); the tab bar uses the shorter `label`.
export const TABS = [
  { href: "/", label: "Stories", title: "Storylines" },
  { href: "/picks", label: "Picks", title: "My picks" },
  { href: "/leaderboard", label: "Leaders", title: "Leaderboard" },
] as const;

export function isActiveTab(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** The header title for a route: the active tab's title, or null off the tabs. */
export function screenTitle(pathname: string): string | null {
  return TABS.find((t) => isActiveTab(pathname, t.href))?.title ?? null;
}
