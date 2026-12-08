"use client";

import * as React from "react";
import { SURFACE_COLOR, TEXT_MUTED_COLOR } from "@/lib/brand-colors";
import { teamGlow } from "@/lib/team-contrast";
import { cn } from "@/lib/utils";
import type { Side } from "./PickButtons";
import { lastNameOf, teamInk } from "./PlayerArt";

// Why (STO-147): a strip of mini story chips under the cards shows where you are and lets you jump. It is not a
// second carousel: every chip's position comes from the active card's index, so the strip can't drift out of sync
// with the cards, including across the loop (last story → Wrap up → #1). The chip at distance d from the active
// slot sits d × STEP from the center, measured the short way round the loop. Only chips that slide between two
// on-screen spots animate; a chip that wraps from one end to the other jumps while it is off screen.
// Compact for v1 (Michael, Dec 8: "sneak it in"): the card has to keep fitting above the tab bar (STO-185), so the
// chips are 32px tall, not the canvas's 48px, and a ::before stretches each button's tap area to 44px. Below 684px
// of viewport height there is no room at all, so the strip hides and the cards alone remain (design.md §3).
const CHIP_W = 120;
const STEP = 128;
/** Chips further than this from the center are off screen on every phone, so they don't animate or take focus. */
const VISIBLE = 2;

export interface TickerStory {
  id: string;
  playerName: string;
  lineLabel: string;
  jerseyNumber: string | null;
  primaryColor: string;
  secondaryColor: string;
  pick: Side | null;
  skipped: boolean;
}

/** Distance from the active slot, the short way round a loop of `n` slots. */
export function loopOffset(slot: number, active: number, n: number): number {
  const d = (((slot - active) % n) + n) % n;
  return d > n / 2 ? d - n : d;
}

function label(s: TickerStory): string {
  const state = s.pick ? `picked ${s.pick.toUpperCase()}` : s.skipped ? "skipped" : "open";
  return `${lastNameOf(s.playerName)}, ${s.lineLabel}, ${state}`;
}

export function StoryTicker({ stories, active, onSelect }: { stories: TickerStory[]; active: number; onSelect: (slot: number) => void }) {
  const n = stories.length + 1; // the Wrap up chip is the last slot, like the end card
  return (
    <nav
      aria-label="Storylines"
      data-testid="story-ticker"
      className="relative h-11 overflow-hidden [mask-image:linear-gradient(90deg,transparent_0,black_9%,black_91%,transparent_100%)] [@media(max-height:683px)]:hidden"
    >
      {Array.from({ length: n }, (_, slot) => {
        const d = loopOffset(slot, active, n);
        const near = Math.abs(d) <= VISIBLE;
        const current = slot === active;
        const story = stories[slot];
        const common = {
          type: "button" as const,
          onClick: () => onSelect(slot),
          tabIndex: near ? undefined : -1,
          "aria-hidden": near ? undefined : true,
          "aria-current": current ? ("true" as const) : undefined,
          "data-offset": d,
          style: { transform: `translateX(${d * STEP}px)`, width: CHIP_W, left: `calc(50% - ${CHIP_W / 2}px)` },
          className: cn(
            "absolute top-1.5 flex h-8 items-center gap-1.5 rounded-control border px-2 text-left",
            // the tap area: 44px tall, reaching 6px into the gaps above and below the chip
            "before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-['']",
            near ? "transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none" : "transition-none",
            current && "border-text shadow-card",
          ),
        };
        if (!story) {
          return (
            <button key="wrap-up" {...common} aria-label="Wrap up" className={cn(common.className, "justify-center border-reward-border bg-reward-deep", current && "border-reward")}>
              {/* the end card's stacked-cards icon, so the chip reads as that slot (the open book is the brand mark) */}
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-reward">
                <rect x="4" y="3" width="13" height="18" rx="2" />
                <path d="M20 6v13a2 2 0 0 1-2 2" />
              </svg>
              <span className="text-xs font-bold whitespace-nowrap text-text">Wrap up</span>
            </button>
          );
        }
        const disc = teamInk(story.primaryColor);
        const glow = teamGlow(story.primaryColor, SURFACE_COLOR, TEXT_MUTED_COLOR).color;
        const glowEnd = teamGlow(story.secondaryColor, SURFACE_COLOR, TEXT_MUTED_COLOR).color;
        return (
          <button
            key={story.id}
            {...common}
            aria-label={label(story)}
            data-pick={story.pick ?? undefined}
            className={cn(
              common.className,
              "bg-surface",
              !current && (story.pick === "yes" ? "border-yes-text" : story.pick === "no" ? "border-no-text" : "border-border"),
              story.skipped && !current && "opacity-55",
            )}
            style={{ ...common.style, backgroundImage: `linear-gradient(110deg, ${glow} 0%, var(--surface) 60%, ${glowEnd} 100%)` }}
          >
            <span
              aria-hidden="true"
              className="grid size-5 shrink-0 place-items-center rounded-pill font-display text-[11px] leading-none font-extrabold"
              style={{ background: disc.background, color: disc.color }}
            >
              {story.jerseyNumber ?? lastNameOf(story.playerName)[0]}
            </span>
            <span aria-hidden="true" className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate font-display text-[13px] leading-none font-extrabold tracking-[0.02em] text-text uppercase">{lastNameOf(story.playerName)}</span>
              <span className="truncate text-[11px] leading-none font-medium text-text-muted">{story.lineLabel}</span>
            </span>
            {story.pick && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute -top-1 -right-1 grid size-4 place-items-center rounded-pill border-2 border-bg font-display text-[11px] leading-none font-extrabold text-white",
                  story.pick === "yes" ? "bg-yes" : "bg-no",
                )}
              >
                {story.pick === "yes" ? "Y" : "N"}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
