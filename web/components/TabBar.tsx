"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { TAB_ICONS, TABS, isActiveTab } from "@/lib/tabs";

// Why (STO-171): a floating glass pill (design.md §2 Glass, §2 Radius) with an icon beside each label; the current tab sits on a
// raised surface with a gold icon, and aria-current says it to screen readers too (never color alone, §7).
export function TabBar() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="pointer-events-none fixed inset-x-0 bottom-0 flex justify-center pb-[max(12px,env(safe-area-inset-bottom))]">
      <ul className="glass pointer-events-auto flex gap-1 rounded-pill p-1.5 shadow-pill">
        {TABS.map(({ href, label }) => {
          const active = isActiveTab(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-1.5 rounded-pill px-3 text-[13px] font-semibold",
                  active ? "bg-surface-raised text-text" : "text-text-muted",
                )}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={active ? "text-reward" : undefined}>
                  {TAB_ICONS[href].map((d) => (
                    <path key={d} d={d} />
                  ))}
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
