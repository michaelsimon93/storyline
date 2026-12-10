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
// slot sits d × --chip-step from the center, measured the short way round the loop. Only chips that slide between two
// on-screen spots animate. A chip that wraps from one end of the loop to the other jumps instead of sliding across
// the strip; that matters on a short day (5 slots or fewer), where every chip is near the center.
// Compact for v1 (Michael, Dec 8: "sneak it in"): the card has to keep fitting above the tab bar (STO-185), so the
// chips are 32px tall on a short screen, and a ::before stretches each button's tap area to 44px. On a taller screen
// they grow toward the canvas's size, with the gaps around them (STO-223). Sizes come from CSS variables in globals.css
// (--chip-h, --chip-w, --chip-step, --gap-above), so the card, chips and gaps share the space in one place. They show only
// the headshot and the line (Michael, Dec 8): the name is already on the card above, and it stays in each chip's
// accessible label. Below 684px of viewport height there is no room at all, so the strip hides (design.md §3).
/** Chips further than this from the center are off screen on every phone, so they don't take focus. */
const VISIBLE = 2;

export interface TickerStory {
  id: string;
  playerName: string;
  lineLabel: string;
  jerseyNumber: string | null;
  headshotUrl: string | null;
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

/** The player's headshot on his team colors, like the pick cells; the jersey number (or initial) when there is no image or it fails. */
function ChipDisc({ story }: { story: TickerStory }) {
  const [brokenUrl, setBrokenUrl] = React.useState<string | null>(null);
  const fill = teamInk(story.secondaryColor);
  const ring = teamInk(story.primaryColor);
  const url = story.headshotUrl;
  const showImage = url !== null && brokenUrl !== url;
  return (
    <span
      aria-hidden="true"
      data-kind={showImage ? "headshot" : "number"}
      className="grid shrink-0 place-items-center overflow-hidden rounded-pill border-2 font-display text-[11px] leading-none font-extrabold"
      style={{ width: "calc(var(--chip-h) - 4px)", height: "calc(var(--chip-h) - 4px)", background: showImage ? fill.background : ring.background, color: ring.color, borderColor: ring.background }}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" onError={() => setBrokenUrl(url)} className="size-full object-cover object-top" />
      ) : (
        story.jerseyNumber ?? lastNameOf(story.playerName)[0]
      )}
    </span>
  );
}

export function StoryTicker({ stories, active, onSelect }: { stories: TickerStory[]; active: number; onSelect: (slot: number) => void }) {
  const n = stories.length + 1; // the Wrap up chip is the last slot, like the end card
  // The active slot as of the last render, to tell a chip that slid one way from one that wrapped round the loop.
  const prev = React.useRef(active);
  React.useEffect(() => {
    prev.current = active;
  }, [active]);
  return (
    <nav
      aria-label="Storylines"
      data-testid="story-ticker"
      // 6px of padding above and below the chips keeps the Y/N badge inside; the carousel above already adds 4px.
      style={{ height: "calc(var(--chip-h) + 12px)", marginTop: "calc(var(--gap-above) - 10px)" }}
      className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent_0,black_9%,black_91%,transparent_100%)] [@media(max-height:683px)]:hidden"
    >
      {Array.from({ length: n }, (_, slot) => {
        const d = loopOffset(slot, active, n);
        const near = Math.abs(d) <= VISIBLE;
        const wrapped = Math.abs(d - loopOffset(slot, prev.current, n)) > n / 2;
        const current = slot === active;
        const story = stories[slot];
        const common = {
          type: "button" as const,
          onClick: () => onSelect(slot),
          tabIndex: near ? undefined : -1,
          "aria-hidden": near ? undefined : true,
          "aria-current": current ? ("true" as const) : undefined,
          "data-offset": d,
          "data-wrapped": wrapped || undefined,
          style: { transform: `translateX(calc(${d} * var(--chip-step)))`, width: "var(--chip-w)", height: "var(--chip-h)", left: "calc(50% - var(--chip-w) / 2)" },
          className: cn(
            "absolute top-1.5 flex items-center gap-2 rounded-control border pr-2.5 pl-0.5 text-left",
            // the tap area: at least 44px tall, reaching 6px into the gaps above and below the chip
            "before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-['']",
            wrapped ? "transition-none" : "transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none",
            current && "shadow-card",
          ),
        };
        if (!story) {
          return (
            <button key="wrap-up" {...common} aria-label="Wrap up" className={cn(common.className, "justify-center bg-reward-deep", current ? "border-reward" : "border-reward-border")}>
              {/* the end card's stacked-cards icon, so the chip reads as that slot (the open book is the brand mark) */}
              <svg aria-hidden="true" width="14" height="14" style={{ width: "calc(var(--chip-h) * 0.44)", height: "calc(var(--chip-h) * 0.44)" }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-reward">
                <rect x="4" y="3" width="13" height="18" rx="2" />
                <path d="M20 6v13a2 2 0 0 1-2 2" />
              </svg>
              <span className="font-bold whitespace-nowrap text-text" style={{ fontSize: "calc(var(--chip-h) * 0.375)" }}>Wrap up</span>
            </button>
          );
        }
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
              // A pick keeps its color when current too; the current chip is marked by its place in the center and the shadow.
              story.pick === "yes" ? "border-yes-text" : story.pick === "no" ? "border-no-text" : current ? "border-text" : "border-border",
              story.skipped && !current && "opacity-55",
            )}
            style={{ ...common.style, backgroundImage: `linear-gradient(110deg, ${glow} 0%, var(--surface) 60%, ${glowEnd} 100%)` }}
          >
            <ChipDisc story={story} />
            <span aria-hidden="true" style={{ fontSize: "calc(var(--chip-h) * 0.47)" }} className="truncate font-display leading-none font-extrabold tracking-[0.02em] text-text uppercase">
              {story.lineLabel}
            </span>
            {story.pick && (
              <span
                aria-hidden="true"
                className={cn(
                  // outlined, not filled: small text on a filled --yes/--no is under 4.5:1 (design.md §7)
                  "absolute -top-1 -right-1 grid size-4 place-items-center rounded-pill border bg-bg font-display text-[11px] leading-none font-extrabold",
                  story.pick === "yes" ? "border-yes-text text-yes-text" : "border-no-text text-no-text",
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
