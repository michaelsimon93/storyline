// Why: the three v1 tabs, labelled per docs/design.md §5 (the ticket used Cards / My Picks / Leaderboard).
// Each tab is a real route, so it has a URL and survives refresh (STO-15). `title` is the screen title the
// header shows on the left of its row (design.md §6, STO-172); the tab bar uses the shorter `label`.
export const TABS = [
  { href: "/", label: "Stories", title: "Storylines" },
  { href: "/picks", label: "Picks", title: "My picks" },
  { href: "/leaderboard", label: "Leaders", title: "Leaderboard" },
] as const;

// Why (STO-226): each tab's icon as SVG path data on a 24px grid, in one place, so a screen that stands for a tab
// (the My Picks empty state) draws the same icon as the tab bar. Picks is Lucide's `receipt` (ISC): a bet slip
// with a dollar sign, Michael's pick over the old check, which read as "done" more than "your picks". Stories is
// Lucide's `book-open`, the brand mark's book (STO-195), over the old speech bubble (STO-227).
export const TAB_ICONS: Record<(typeof TABS)[number]["href"], readonly string[]> = {
  "/": [
    "M12 7v14",
    "M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z",
  ], // open book: the stories (same as the brand mark)
  "/picks": [
    "M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z",
    "M16 8h-6a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H8",
    "M12 17V7",
  ], // receipt with a dollar sign: your picks
  "/leaderboard": ["M6 20V10m6 10V4m6 16v-7"], // bars
};

export function isActiveTab(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** The header title for a route: the active tab's title, or null off the tabs. */
export function screenTitle(pathname: string): string | null {
  return TABS.find((t) => isActiveTab(pathname, t.href))?.title ?? null;
}
