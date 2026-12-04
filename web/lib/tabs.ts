// Why: the four v1 tabs in one place (STO-15, docs/design.md §6). List and Leaderboard are
// "Coming soon" screens until after v1; each tab is a real route so it has a URL and survives refresh.
export const TABS = [
  { href: "/", label: "Cards" },
  { href: "/picks", label: "My Picks" },
  { href: "/list", label: "List" },
  { href: "/leaderboard", label: "Leaderboard" },
] as const;

export function isActiveTab(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
