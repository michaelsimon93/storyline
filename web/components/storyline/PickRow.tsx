"use client";

import * as React from "react";
import { FALLBACK_TEAM_SECONDARY, SURFACE_COLOR, TEXT_MUTED_COLOR } from "@/lib/brand-colors";
import { formatBalance, formatMoney, formatPct, payoutCents } from "@/lib/money";
import { teamGlow } from "@/lib/team-contrast";
import { cn } from "@/lib/utils";
import type { Side } from "./PickButtons";
import { initialsOf, teamInk } from "./PlayerArt";

// Why: one My Picks row, statuses match the card states (design.md §3, §6). Every result carries a word as
// well as a color (§7). Ruled out stays "$5 back when the game settles" until the market voids, then it reads
// "$5.00 refunded", because the market is the source of truth (STO-14, ADR-004). "Didn't play" is a void where
// ESPN never listed the player Out.
// STO-213 (Michael, Dec 8): each pick is its own rounded cell instead of a row in one divided list, with a team-color
// gradient, the player's headshot and a YES/NO price chip, so a pick reads like the card it came from. The content is the
// same as before: player, line, side and price, status, detail.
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
  /** Live: what he has so far, "18 PTS so far". */
  liveStat?: string;
  /** Live: the picked side's price now, cents ("now 71%"), shown when there's no live stat yet (STO-23 adds that). */
  nowCents?: number;
  /** Ruled out: true once the market voided and the stake is back. */
  refunded?: boolean;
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

/** The side and price the pick was placed at, styled like a resting pick button so it reads as the pick, not a label. */
function SideChip({ side, priceCents }: { side: Side; priceCents: number }) {
  return (
    <span
      data-side={side}
      className={cn(
        "inline-flex shrink-0 items-baseline gap-1 rounded-pill border px-2 py-0.5 font-display leading-none",
        side === "yes" ? "border-yes-border bg-yes-soft text-yes-text" : "border-no-border bg-no-soft text-no-text",
      )}
    >
      <span className="text-[13px] font-bold tracking-[0.06em] uppercase">{side}</span>
      <span className="text-[15px] font-extrabold">{formatPct(priceCents)}</span>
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
  let note: string | undefined;
  switch (p.kind) {
    case "live": status = p.timeLabel ? `Live · ${p.timeLabel}` : "Live"; detail = p.liveStat ?? (p.nowCents !== undefined ? `now ${formatPct(p.nowCents)}` : undefined); break;
    case "upcoming": status = p.timeLabel ?? "Upcoming"; detail = `pays ${pays}`; break;
    case "result-pending": status = "Pending"; tone = "text-void"; break;
    case "won": status = "Won"; detail = pays; tone = "text-win"; break;
    case "lost": status = "Lost"; detail = formatMoney(p.stakeCents); tone = "text-loss"; break;
    case "ruled-out":
      status = "Ruled out"; tone = "text-void";
      // The amount, so it reads like Won and Lost beside it (Michael, Dec 8): "$5.00 refunded".
      if (p.refunded) detail = `${formatMoney(p.stakeCents)} refunded`;
      else note = `${formatBalance(p.stakeCents)} back when the game settles`;
      break;
    case "didnt-play": status = "Didn't play"; detail = `${formatMoney(p.stakeCents)} refunded`; tone = "text-void"; break;
  }

  return (
    <li
      data-kind={p.kind}
      data-testid="pick-cell"
      data-glow-start={start}
      data-glow-end={end}
      className={cn("flex min-h-[76px] items-center gap-3 rounded-tile border border-border-subtle bg-surface p-3", p.className)}
      style={{ backgroundImage: `linear-gradient(100deg, ${start} 0%, ${start} 25%, ${end} 75%, ${end} 100%)` }}
    >
      <HeadshotDisc name={p.playerName} url={p.headshotUrl ?? null} primary={p.teamColor} secondary={p.secondaryColor ?? FALLBACK_TEAM_SECONDARY} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-text">{p.playerName}</p>
        <div className="mt-1 flex min-w-0 items-center gap-2">
          <span className="truncate text-[13px] text-text-muted">{p.lineLabel}</span>
          <SideChip side={p.side} priceCents={p.priceCents} />
        </div>
        {/* Wraps rather than cut off "$5 back when the game settles" (STO-19 ui-reviewer). */}
        {note && <p className="mt-1 text-[13px] text-text-muted">{note}</p>}
      </div>
      <div className="shrink-0 text-right">
        <p className={cn("text-[13px] font-bold tracking-[0.04em] uppercase", tone)}>{status}</p>
        {detail && <p className="text-[13px] text-text-muted">{detail}</p>}
      </div>
    </li>
  );
}
