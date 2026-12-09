"use client";

import * as React from "react";
import { BG_COLOR, TEXT_COLOR } from "@/lib/brand-colors";
import { textOnTeamColor } from "@/lib/team-contrast";
import { cn } from "@/lib/utils";

// Why: every card works without an image (design.md §3). The art area shows the ESPN headshot; when the URL is
// missing or the image fails to load it falls back to a disc with the jersey number, and if ESPN has no number
// either (new signings), the same disc shows the player's initials (STO-152, option A). The disc is one element
// with different text, not a new component. Team colors are the only colors allowed outside the tokens: they
// arrive as props and go through textOnTeamColor, which darkens mid-tones so the ink holds 4.5:1 even under
// the card's sheen (the 5.6:1 flat target) (STO-151, TEAM_TEXT_TARGET).
export interface TeamArt {
  playerName: string;
  teamAbbr: string;
  /** Not stored yet (players has no position column): the name band shows the team alone when null. */
  position?: string | null;
  /** ESPN jersey number as text ("23"), or null when ESPN omits it. */
  jerseyNumber: string | null;
  headshotUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
}

const SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv", "v"]);

export function initialsOf(name: string): string {
  // Skip generational suffixes: "Gary Payton II" is GP, not GI.
  const words = name.trim().split(/\s+/).filter((w) => w && !SUFFIXES.has(w.toLowerCase().replace(/\./g, "")));
  if (words.length === 0) return "?";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase();
}

/** The name a ticker chip shows: the last word, skipping suffixes ("Jaren Jackson Jr." is JACKSON). */
export function lastNameOf(name: string): string {
  const words = name.trim().split(/\s+/).filter((w) => w && !SUFFIXES.has(w.toLowerCase().replace(/\./g, "")));
  return words.length ? words[words.length - 1] : name.trim();
}

/** The color to paint and the token ink to put on it. */
export function teamInk(teamHex: string): { background: string; color: string } {
  const r = textOnTeamColor(teamHex, TEXT_COLOR, BG_COLOR);
  return { background: r.background, color: r.tone === "light" ? "var(--text)" : "var(--bg)" };
}

/** The icon beside the hook name. Hot streak gets a flame (Michael, STO-190); every other hook keeps the bolt. */
export type HookIcon = "bolt" | "flame";

const HOOK_ICON_PATHS: Record<HookIcon, string> = {
  bolt: "M7 0 0 9h4.5L3.5 16 12 6H7.5z",
  // A two-lobed flame in the bolt's 12×16 box, so the badge doesn't shift when the icon changes.
  flame:
    "M6.4 0C6.9 3 9 4.4 10.5 6.6c1 1.5 1.5 3 1.5 4.4C12 14 9.4 16 6 16s-6-2-6-5c0-2.4 1.3-4 2.6-5.3-.1 1.5.4 2.8 1.6 3.4C4 6 4.6 2.6 6.4 0Zm-.2 9.3C5 10.4 4.2 11.4 4.2 12.6c0 1.2.8 2 1.8 2s1.8-.8 1.8-2c0-1.2-.6-2.2-1.6-3.3Z",
};

function HookIconSvg({ icon }: { icon: HookIcon }) {
  return (
    <svg data-icon={icon} aria-hidden="true" width="12" height="14" viewBox="0 0 12 16" fill="currentColor" fillRule="evenodd" className="text-reward">
      <path d={HOOK_ICON_PATHS[icon]} />
    </svg>
  );
}

export function PlayerArt({
  art,
  hook,
  hookIcon = "bolt",
  badge,
  className,
}: {
  art: TeamArt;
  hook: string;
  hookIcon?: HookIcon;
  /** The status badge, rendered by the card. Left out before tip-off. */
  badge?: React.ReactNode;
  className?: string;
}) {
  // Keyed by URL, so a reused slot with a new headshot gets a fresh try.
  const [brokenUrl, setBrokenUrl] = React.useState<string | null>(null);
  const primary = teamInk(art.primaryColor);
  const secondary = teamInk(art.secondaryColor);
  const showImage = art.headshotUrl !== null && brokenUrl !== art.headshotUrl;
  const discText = art.jerseyNumber ?? initialsOf(art.playerName);

  return (
    // Why radial: the art is a team-color glow behind the disc, fading to --surface toward the edges (the canvas,
    // design.md §3). The old 160deg linear gradient lit only the top-left corner, so once the disc was centered
    // (STO-204) it sat on the dark half and the art read as unlit. The glow uses the band's color so they match (STO-209).
    <div
      data-testid="art"
      className={cn("relative flex h-[184px] flex-col overflow-hidden", className)}
      style={{ backgroundImage: `radial-gradient(circle at 50% 40%, ${primary.background} 0%, var(--surface) 78%)` }}
    >
      {/* The top row holds only the status badge now, on the right; the hook moved onto the disc (STO-198). It floats
          over the art so the disc centers in the whole space above the name band. */}
      <div data-testid="art-top-row" className="absolute inset-x-0 top-0 z-10 flex min-h-10 items-start justify-end p-2">
        {badge}
      </div>

      {/* Why: the hook tag sits on the disc's bottom edge (Michael, Dec 8, option B): it frees the top-left corner
          so the headshot can grow from 96px to 112px, and nothing below the name band moves. 112px, not the 124px
          mocked, because the top-right badge must clear the ring: once the disc is centered, Paused clears it by
          11px, and Locked and Ruled out are icon-only so they clear it too (STO-204). The tag is placed from the disc's own box (bottom-0, half its height below), so it stays on the
          edge if the disc size changes. A solid --bg pill with a --border edge reads on any headshot or team color,
          where the old see-through scrim would not.
          The disc and tag are centered as one group in the space above the name band (Michael, Dec 8), so the tag
          no longer touches the band. pb-3 reserves the tag's lower half (half of h-6), which hangs below the disc;
          flex does the math, so the gaps stay equal if the art or band height changes. */}
      <div data-testid="art-stage" className="grid min-h-0 flex-1 place-items-center pb-3">
        <div className="relative">
          {/* One ring disc for both states (the canvas, Michael Dec 7): the headshot or the number sits inside it. The ring takes the band's ink, a token, so it reads on any team color. */}
          <span
            data-testid="art-disc"
            data-kind={showImage ? "headshot" : art.jerseyNumber ? "number" : "initials"}
            className="grid size-[112px] place-items-center overflow-hidden rounded-pill border-4 font-display text-[44px] leading-none font-extrabold"
            style={{ background: secondary.background, color: secondary.color, borderColor: primary.color }}
          >
            {showImage ? (
              // alt="" because the name band carries the name (design.md §3).
              // eslint-disable-next-line @next/next/no-img-element
              <img src={art.headshotUrl!} alt="" onError={() => setBrokenUrl(art.headshotUrl)} className="size-full object-cover object-top" />
            ) : (
              discText
            )}
          </span>
          <span
            data-testid="hook-tag"
            className="absolute bottom-0 left-1/2 z-10 inline-flex h-6 -translate-x-1/2 translate-y-1/2 items-center gap-1 rounded-pill border border-border bg-bg px-3 text-xs font-bold tracking-[0.08em] whitespace-nowrap text-text uppercase"
          >
            <HookIconSvg icon={hookIcon} />
            {hook}
          </span>
        </div>
      </div>

      <div
        data-testid="name-band"
        className="relative flex items-center justify-between gap-2 px-4 py-2 font-display font-bold uppercase"
        style={{ background: primary.background, color: primary.color }}
      >
        <span className="truncate text-[22px] leading-none">{art.playerName}</span>
        <span className="shrink-0 text-[15px] tracking-[0.06em]">
          {art.position ? `${art.teamAbbr} · ${art.position}` : art.teamAbbr}
        </span>
      </div>
    </div>
  );
}
