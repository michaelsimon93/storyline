"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { TABS, isActiveTab } from "@/lib/tabs";

// Why: a floating glass pill (design.md §2 Glass, §2 Radius) with an icon over each label; the current tab sits on a
// raised surface with a gold icon, and aria-current says it to screen readers too (never color alone, §7).
const ICONS: Record<string, string> = {
  "/": "M4 5h16v11H8l-4 4V5z", // speech bubble: the stories
  "/picks": "M5 12l4 4 10-10", // check: your picks
  "/list": "M4 6h16M4 12h16M4 18h16", // rows
  "/leaderboard": "M6 20V10m6 10V4m6 16v-7", // bars
};

export function TabBar() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="pointer-events-none fixed inset-x-0 bottom-0 flex justify-center pb-[max(12px,env(safe-area-inset-bottom))]">
      <ul className="glass pointer-events-auto flex gap-1 rounded-pill p-1.5 shadow-[0_8px_24px_rgba(0,0,0,.45)]">
        {TABS.map(({ href, label }) => {
          const active = isActiveTab(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 min-w-16 flex-col items-center justify-center gap-0.5 rounded-pill px-3 text-xs font-semibold",
                  active ? "bg-surface-raised text-text" : "text-text-muted",
                )}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={active ? "text-reward" : undefined}>
                  <path d={ICONS[href]} />
                </svg>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
