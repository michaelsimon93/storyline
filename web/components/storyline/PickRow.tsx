"use client";

import * as React from "react";
import { FALLBACK_TEAM_SECONDARY, SURFACE_COLOR, TEXT_MUTED_COLOR } from "@/lib/brand-colors";
import { formatBalance, formatMoney, formatPct, payoutCents } from "@/lib/money";
import { teamGlow } from "@/lib/team-contrast";
import { cn } from "@/lib/utils";
import type { Side } from "./PickButtons";
import { initialsOf, teamInk } from "./PlayerArt";

// Why: one My Picks row, statuses match the card states (design.md §3, §6). Every result carries a word as
// well as a color (§7). Ruled out says "$5 refund pending" until the market voids, then "$5.00 refunded", because the market is the source of truth (STO-14, ADR-004). "Didn't play" is a void where
// ESPN never listed the player Out.
// STO-213 (Michael, Dec 8): each pick is its own rounded cell instead of a row in one divided list, with a team-color
// gradient and the player's headshot, so a pick reads like the card it came from. The content is the same as before:
// player, the market line ("25+ PTS · YES at 58%"), status, detail.
export type PickRowKind = "live" | "upcoming" | "result-pending" | "won" | "lost" | "ruled-out" | "didnt-play";

export interface PickRowProps {
  kind: PickRowKind;
  playerName: string;
  /** "25+ PTS" */
  lineLabel: string;
  side: Side;
  /** The price the pick was placed at, cents 1–99. */
  priceCents: number;
  stakeCents: number;
  /** Team primary: the cell's glow and the disc's ring (design.md §2: team colors are allowed in PickRow). */
  teamColor: string;
  /** Team secondary: the disc's fill, behind the headshot or the initials. */
  secondaryColor?: string;
  /** ESPN headshot; null or a failed load shows the initials. */
  headshotUrl?: string | null;
  /** Upcoming: the tip-off time. Live: the period ("Q3"). */
  timeLabel?: string;
  /** Live: what he has so far, "18 PTS so far", under the market line (STO-23 supplies it). */
  liveStat?: string;
  /** Live: the picked side's price now, cents, beside the word: "Live · 71%". */
  nowCents?: number;
  /** Ruled out: true once the market voided and the stake is back. */
  refunded?: boolean;
  /** Opens the pick's sheet (STO-251). The whole cell is the button. */
  onSelect?: () => void;
  className?: string;
}

function HeadshotDisc({ name, url, primary, secondary }: { name: string; url: string | null; primary: string; secondary: string }) {
  // Keyed by URL like the card's art (PlayerArt), so a new headshot in the same slot gets a fresh try.
  const [brokenUrl, setBrokenUrl] = React.useState<string | null>(null);
  const fill = teamInk(secondary);
  const ring = teamInk(primary);
  const showImage = url !== null && brokenUrl !== url;
  return (
    <span
      aria-hidden="true"
      data-testid="pick-disc"
      data-kind={showImage ? "headshot" : "initials"}
      className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-pill border-2 font-display text-[17px] font-extrabold"
      style={{ background: fill.background, color: fill.color, borderColor: ring.background }}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url!} alt="" onError={() => setBrokenUrl(url)} className="size-full object-cover object-top" />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}

export function PickRow(p: PickRowProps) {
  const pays = formatMoney(payoutCents(p.priceCents, p.stakeCents));
  // The cell runs from the team primary (left) to the secondary (right), blended across the middle, so the color
  // carries through the whole cell (Michael, Dec 8: the first version faded to plain surface by halfway). Each end is
  // the team color mixed into --surface; teamGlow measures it against --text-muted, the dimmest text in the cell, and
  // steps it down for light colors (Spurs silver, Lakers gold, Nets white). Every point between two passing ends is
  // darker than the lighter end, so the blend passes too (design.md §6).
  const start = teamGlow(p.teamColor, SURFACE_COLOR, TEXT_MUTED_COLOR).color;
  const end = teamGlow(p.secondaryColor ?? FALLBACK_TEAM_SECONDARY, SURFACE_COLOR, TEXT_MUTED_COLOR).color;

  let status: string;
  let detail: string | undefined;
  let tone = "text-text";
  // Tonight's picks say what they pay, with the whole stake as in the card's payout line (design.md §4): "$5 pays $8.62".
  const stakePays = `${formatBalance(p.stakeCents)} pays ${pays}`;
  switch (p.kind) {
    // Live carries the picked side's price now beside the word (Michael, Dec 8), so the detail line can say what it pays.
    // Before the first price arrives it falls back to the period ("Q3"), else the word alone.
    case "live":
      status = p.nowCents !== undefined ? `Live · ${formatPct(p.nowCents)}` : p.timeLabel ? `Live · ${p.timeLabel}` : "Live";
      detail = stakePays;
      break;
    case "upcoming": status = p.timeLabel ?? "Upcoming"; detail = stakePays; break;
    case "result-pending": status = "Pending"; tone = "text-void"; break;
    case "won": status = "Won"; detail = pays; tone = "text-win"; break;
    case "lost": status = "Lost"; detail = formatMoney(p.stakeCents); tone = "text-loss"; break;
    // The amount on both sides of the void, so it reads like Won and Lost beside it (Michael, Dec 8): "$5.00 refund
    // pending" until the market voids, then "$5.00 refunded". We never void picks ourselves (spec §5).
    case "ruled-out":
      status = "Ruled out"; tone = "text-void";
      // Pending drops the cents ("$5 refund pending", a whole stake in a short line, §4) so it clears the market line
      // on a phone (Michael, Dec 8); the settled refund keeps them like the other settled amounts.
      detail = p.refunded ? `${formatMoney(p.stakeCents)} refunded` : `${formatBalance(p.stakeCents)} refund pending`;
      break;
    case "didnt-play": status = "Didn't play"; detail = `${formatMoney(p.stakeCents)} refunded`; tone = "text-void"; break;
  }
  const sub = `${p.lineLabel} · ${p.side.toUpperCase()} at ${formatPct(p.priceCents)}`;

  return (
    <li className={p.className}>
      <Cell
        onSelect={p.onSelect}
        data-kind={p.kind}
        data-testid="pick-cell"
        data-glow-start={start}
        data-glow-end={end}
        className="flex min-h-[76px] w-full items-center gap-3 rounded-tile border border-border-subtle bg-surface p-3 text-left"
        style={{ backgroundImage: `linear-gradient(100deg, ${start} 0%, ${start} 25%, ${end} 75%, ${end} 100%)` }}
      >
        <HeadshotDisc name={p.playerName} url={p.headshotUrl ?? null} primary={p.teamColor} secondary={p.secondaryColor ?? FALLBACK_TEAM_SECONDARY} />
        <div className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-text">{p.playerName}</span>
          {/* The market line, as before the cells (Michael, Dec 8: the side chip read as a button). */}
          <span className="mt-0.5 block truncate text-[13px] text-text-muted">{sub}</span>
          {p.liveStat && <span className="block text-[13px] text-text-muted">{p.liveStat}</span>}
        </div>
        <div className="shrink-0 text-right">
          <span className={cn("inline-flex items-center gap-1.5 text-[13px] font-bold tracking-[0.04em] uppercase", tone)}>
            {/* The Live dot, always beside the word, as on the card's line row (design.md §3, STO-197). */}
            {p.kind === "live" && <span aria-hidden="true" className="size-1.5 rounded-pill bg-live" />}
            {status}
          </span>
          {detail && <span className="block text-[13px] text-text-muted">{detail}</span>}
        </div>
      </Cell>
    </li>
  );
}

// A button when the row opens its sheet (STO-251), a plain box otherwise (the catalog's static rows).
function Cell({ onSelect, children, ...rest }: React.HTMLAttributes<HTMLElement> & { onSelect?: () => void; [k: `data-${string}`]: string }) {
  if (!onSelect) return <div {...rest}>{children}</div>;
  return (
    <button type="button" aria-haspopup="dialog" onClick={onSelect} {...rest} className={cn(rest.className, "cursor-pointer active:opacity-80")}>
      {children}
    </button>
  );
}
