// Why: the four v1 tabs, labelled per docs/design.md §5 (the ticket used Cards / My Picks / Leaderboard).
// Each tab is a real route, so it has a URL and survives refresh (STO-15).
export const TABS = [
  { href: "/", label: "Stories" },
  { href: "/picks", label: "Picks" },
  { href: "/list", label: "List" },
  { href: "/leaderboard", label: "Leaders" },
] as const;

export function isActiveTab(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
