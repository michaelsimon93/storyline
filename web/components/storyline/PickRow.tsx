import { formatBalance, formatMoney, formatPct, payoutCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Side } from "./PickButtons";
import { initialsOf, teamInk } from "./PlayerArt";

// Why: one My Picks row, statuses match the card states (design.md §3, §6). Every result carries a word as
// well as a color (§7). Ruled out stays "$5 back when the game settles" until the market voids, then it reads
// "Refunded", because the market is the source of truth (STO-14, ADR-004). "Didn't play" is a void where
// ESPN never listed the player Out.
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
  /** Team color for the avatar (design.md §2: allowed in PickRow avatars). */
  teamColor: string;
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

export function PickRow(p: PickRowProps) {
  const ink = teamInk(p.teamColor);
  const sub = `${p.lineLabel} · ${p.side.toUpperCase()} at ${formatPct(p.priceCents)}`;
  const pays = formatMoney(payoutCents(p.priceCents, p.stakeCents));

  let status: string;
  let detail: string | undefined;
  let tone = "text-text";
  let subline = sub;
  switch (p.kind) {
    case "live": status = p.timeLabel ? `Live · ${p.timeLabel}` : "Live"; detail = p.liveStat ?? (p.nowCents !== undefined ? `now ${formatPct(p.nowCents)}` : undefined); break;
    case "upcoming": status = p.timeLabel ?? "Upcoming"; detail = `pays ${pays}`; break;
    case "result-pending": status = "Result pending"; tone = "text-void"; break;
    case "won": status = "Won"; detail = `${pays} paid`; tone = "text-win"; break;
    case "lost": status = "Lost"; detail = formatMoney(p.stakeCents); tone = "text-loss"; break;
    case "ruled-out":
      status = "Ruled out"; tone = "text-void";
      subline = p.refunded ? sub : `${formatBalance(p.stakeCents)} back when the game settles`;
      detail = p.refunded ? "Refunded" : undefined;
      break;
    case "didnt-play": status = "Didn't play"; detail = "Refunded"; tone = "text-void"; break;
  }

  return (
    <li data-kind={p.kind} className={cn("flex min-h-16 items-center gap-3 border-b border-border-subtle py-3", p.className)}>
      <span
        aria-hidden="true"
        className="grid size-11 shrink-0 place-items-center rounded-pill font-display text-[17px] font-extrabold"
        style={{ background: ink.background, color: ink.color }}
      >
        {initialsOf(p.playerName)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-text">{p.playerName}</p>
        {/* A status sub-line wraps rather than cut off "$5 back when the game settles" (STO-19 ui-reviewer). */}
        <p className={cn("text-[13px] text-text-muted", subline === sub && "truncate")}>{subline}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className={cn("text-[13px] font-bold tracking-[0.04em] uppercase", tone)}>{status}</p>
        {detail && <p className="text-[13px] text-text-muted">{detail}</p>}
      </div>
    </li>
  );
}
