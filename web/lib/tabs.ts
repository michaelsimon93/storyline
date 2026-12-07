// Why: the three v1 tabs, labelled per docs/design.md §5 (the ticket used Cards / My Picks / Leaderboard). List is not a tab: it is the second view of Stories, reached from the Cards | List switch (STO-171).
// Each tab is a real route, so it has a URL and survives refresh (STO-15).
export const TABS = [
  { href: "/", label: "Stories" },
  { href: "/picks", label: "Picks" },
  { href: "/leaderboard", label: "Leaders" },
] as const;

export function isActiveTab(pathname: string, href: string): boolean {
  // The List view belongs to Stories, so Stories stays current there.
  return href === "/" ? pathname === "/" || pathname === "/list" || pathname.startsWith("/list/") : pathname === href || pathname.startsWith(`${href}/`);
}
