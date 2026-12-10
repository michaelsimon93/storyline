"use client";

import type * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { TAB_ICONS, TABS, isActiveTab } from "@/lib/tabs";

// Why (STO-171, STO-230): a floating liquid-glass pill (design.md §2 Glass) with an icon beside each label. The current
// tab sits in a clear lens with a gold icon, and aria-current says it to screen readers too (never color alone, §7).
// The tabs share one width so the lens can slide between them with a transform alone (no measuring); the bar lives in
// the (app) layout, so it stays mounted across tab routes and the slide plays on every switch. --tab-pad and --tab-gap
// drive the padding, the gap and the lens's size and step, so the lens can't drift off its tab. The 7px padding keeps
// the bar 58px tall (the old 6px plus its 1px border), which the Stories sizing calc in globals.css assumes.
const BAR_VARS = { "--tab-pad": "7px", "--tab-gap": "4px" } as React.CSSProperties;
export function TabBar() {
  return <TabBarView pathname={usePathname()} />;
}

export function TabBarView({ pathname }: { pathname: string }) {
  const current = TABS.findIndex((t) => isActiveTab(pathname, t.href));
  return (
    <nav aria-label="Main" className="pointer-events-none fixed inset-x-0 bottom-0 flex justify-center pb-[max(12px,env(safe-area-inset-bottom))]">
      <div className="liquid-glass pointer-events-auto rounded-pill p-(--tab-pad)" style={BAR_VARS}>
        {current >= 0 && (
          <span
            aria-hidden="true"
            data-testid="tab-lens"
            className="absolute top-(--tab-pad) bottom-(--tab-pad) left-(--tab-pad) w-[calc((100%-2*var(--tab-pad)-2*var(--tab-gap))/3)] rounded-pill bg-liquid-lens shadow-liquid-lens transition-transform duration-(--motion-sheet) ease-(--ease-lens) motion-reduce:transition-none"
            style={{ transform: `translateX(calc(${current} * (100% + var(--tab-gap))))` }}
          />
        )}
        <ul className="relative grid grid-cols-3 gap-(--tab-gap)">
        {TABS.map(({ href, label }) => {
          const active = isActiveTab(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-1.5 rounded-pill px-2 text-[13px] font-semibold transition-colors duration-(--motion-fast)",
                  active ? "text-text" : "text-text-2",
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
      </div>
    </nav>
  );
}
