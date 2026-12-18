import * as React from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBalance, formatMoney, formatPct, payoutCents } from "@/lib/money";
import { tipoffLabel } from "@/lib/deck";
import { cn } from "@/lib/utils";
import { PayoutLine } from "./PayoutLine";
import { PickButtons, type Side } from "./PickButtons";
import { PlayerArt, type HookIcon, type TeamArt } from "./PlayerArt";
import { StatusBadge, type StatusKind } from "./StatusBadge";

// Why: ONE card with a `state` prop, and no state outside design.md §3's table (STO-43, Michael's call: all 14
// rows, Live included as a v1.1 preview). The card only renders. It never works out its state from raw data:
// the screen (or card_feed, STO-41) decides, so that rule lives in one place.
//   Ruled out: the refund waits for Kalshi to void, because the market is the source of truth (STO-14, ADR-004).
//   Paused: split from Ruled out because a paused market refunds nothing; still open in design.md §8.
//   Out of funds: status beats balance, so Locked/Final/Ruled out never show the balance message.
//   Won shows the gross payout from payoutCents(pick price), the same rule as settlement; Lost shows the stake.
//   Grayscale only on Ruled out and Void.
export const CARD_STATES = [
  "loading", "open", "picked", "price-delayed", "out-of-funds", "ruled-out", "paused",
  "locked", "final-pending", "won", "lost", "void", "final-no-pick", "live",
] as const;
export type CardState = (typeof CARD_STATES)[number];

export interface CardStory extends TeamArt {
  /** Hook name on the art area's top left ("Revenge game"). */
  hook: string;
  /** The icon beside the hook. Defaults to the bolt. */
  hookIcon?: HookIcon;
  /** The stat and line ("25+ PTS"). */
  lineLabel: string;
  /** The opponent: "vs BOS" at home, "at BOS" on the road. Empty when we don't know it. */
  matchup: string;
  /** The tip-off time, "7:30 PM ET". Live and Final cards show the game's status in its place (STO-197). */
  tipoff: string;
  blurb: string;
}

export interface CardPick {
  side: Side;
  /** The price the server confirmed (place_pick), in cents 1–99. */
  priceCents: number;
  /** The stake this pick was placed with. The footer shows it, so a later config change can't rewrite an old pick. */
  stakeCents: number;
}

export interface CardDetails {
  story: CardStory;
  /** Current asks. On Price delayed they are the last known price. */
  prices?: { yesCents: number; noCents: number } | null;
  /** When `prices` was last confirmed (ISO). Price delayed says "Last updated 2:45 PM ET" from it. */
  pricesUpdatedAt?: string | null;
  pick?: CardPick | null;
  stakeCents: number;
  balanceCents?: number;
  /** Out of funds: the daily claim and its size (STO-22). Left out when the claim status couldn't load: then the card says "You need $5 to pick". */
  claim?: { available: boolean; busy?: boolean };
  /** Void / Final no pick: which way it went. */
  settlement?: { ruledOut?: boolean; hit?: Side };
  /** The optional stat row: "Finished with 31 PTS · needed 25" or "18 PTS so far · needs 7 more". */
  statRow?: string;
  /** Live: the period, "Q3". */
  period?: string;
  /** A pick is in flight: the buttons are off until place_pick answers, so a double tap can't place two. */
  busy?: boolean;
  /**
   * The pick sheet (STO-251): its tiles carry the money, so the footer keeps only words they can't say (Ruled out,
   * Didn't play, Paused, Price delayed) and is dropped otherwise.
   */
  compactFooter?: boolean;
  /** A failed pick ("Couldn't place that pick..."), shown in the footer of an Open card. */
  pickError?: string | null;
  onPick?: (side: Side) => void;
  onClaim?: () => void;
}

// Why: states that can't render without a pick (or a result) require it in the type, so a settled card can never
// be built with live buttons or a made-up "WON · $0.00" (STO-43 review).
type StateProps =
  | { state: "picked" | "won" | "lost"; pick: CardPick }
  | { state: "final-no-pick"; settlement: { hit: Side; ruledOut?: boolean } }
  | { state: Exclude<CardState, "loading" | "picked" | "won" | "lost" | "final-no-pick"> };

export type StoryCardProps = ({ state: "loading"; className?: string }) | (CardDetails & StateProps & { className?: string });

const POST_TIPOFF: CardState[] = ["locked", "final-pending", "won", "lost", "void", "final-no-pick", "live"];

// Why: before tip-off there is no badge. The time is already in the line row ("vs CHI · 8:00 PM ET"), so showing it
// again in the corner said the same thing twice (STO-174). Live and Final are the game's status, so they take the
// time's place in the line row instead of a corner badge (Michael, STO-197). Only states about the pick get a badge.
function badgeFor(p: Extract<StoryCardProps, { story?: unknown }>): { kind: StatusKind; label?: string } | null {
  switch (p.state) {
    case "ruled-out": return { kind: "ruled-out" };
    case "paused": return { kind: "paused" };
    case "locked": return { kind: "locked" };
    case "void": return { kind: p.settlement?.ruledOut ? "ruled-out" : "void" };
    default: return null;
  }
}

const FINAL_STATES: CardState[] = ["final-pending", "won", "lost", "final-no-pick"];

// The right side of the line row: "vs MIA · 7:00 PM ET", "vs MIA · ● Live", "vs MIA · Final". The status is a word,
// never the dot's color alone (design.md §7). The dot is static: nothing pulses until v1.1.
function GameStatus({ p }: { p: Extract<StoryCardProps, { story?: unknown }> }) {
  const { matchup, tipoff } = p.story;
  const sep = matchup ? `${matchup} · ` : "";
  const status = "font-bold text-text";
  if (p.state === "live") {
    return (
      <span data-testid="game-status" className="text-[13px] text-text-muted">
        {sep}
        <span className={status}><span aria-hidden="true" className="text-live">● </span>Live{p.period ? ` · ${p.period}` : ""}</span>
      </span>
    );
  }
  if (FINAL_STATES.includes(p.state)) {
    return <span data-testid="game-status" className="text-[13px] text-text-muted">{sep}<span className={status}>Final</span></span>;
  }
  return <span data-testid="game-status" className="text-[13px] text-text-muted">{sep}{tipoff}</span>;
}

function Footer({ p }: { p: Extract<StoryCardProps, { story?: unknown }> }) {
  const { pick, prices, stakeCents } = p;
  const muted = "text-center text-xs leading-5 text-text-muted";
  const big = "text-center font-display text-base leading-5 font-bold tracking-[0.04em]";
  switch (p.state) {
    case "open":
      if (p.pickError) return <p role="status" className={cn(muted, "text-error")}>{p.pickError}</p>;
      return prices ? <PayoutLine variant="before" stakeCents={stakeCents} yesCents={prices.yesCents} noCents={prices.noCents} /> : null;
    case "picked":
      return pick ? <PayoutLine variant="after" side={pick.side} priceCents={pick.priceCents} stakeCents={pick.stakeCents} /> : null;
    case "price-delayed":
      // The buttons already show the last price, so the footer only says how old it is (STO-177).
      if (!prices) return <p className={muted}>Waiting for a price</p>;
      return <p className={muted}>{p.pricesUpdatedAt ? `Last updated ${tipoffLabel(p.pricesUpdatedAt)} ET` : "Price may be out of date"}</p>;
    case "out-of-funds":
      // We can't say "unlocks tomorrow" while we can't tell whether today's claim is still available.
      if (!p.claim) return <p className={muted}>You need {formatBalance(stakeCents)} to pick. You have {formatBalance(p.balanceCents ?? 0)}.</p>;
      return (
        <PayoutLine
          variant="low-balance"
          balanceCents={p.balanceCents ?? 0}
          claimAvailable={p.claim?.available ?? false}
        />
      );
    case "ruled-out":
      return <p className={muted}>{pick ? `Ruled out · ${formatBalance(stakeCents)} back when the game settles` : "Ruled out"}</p>;
    case "paused":
      return <p className={muted}>Picks paused until trading resumes</p>;
    case "locked":
    case "live": {
      const now = pick && prices ? (pick.side === "yes" ? prices.yesCents : prices.noCents) : null;
      return (
        <p className={muted}>
          {pick ? `Your ${pick.side.toUpperCase()} at ${formatPct(pick.priceCents)}${now !== null ? ` · now ${formatPct(now)}` : ""}` : "Picks closed at tip-off"}
        </p>
      );
    }
    case "final-pending":
      return <p className={cn(muted, "text-void")}>Result pending</p>;
    case "won":
      return <p className={cn(big, "text-win")}>WON · {formatMoney(pick ? payoutCents(pick.priceCents, stakeCents) : 0)}</p>;
    case "lost":
      return <p className={cn(big, "text-loss")}>LOST · {formatMoney(stakeCents)}</p>;
    case "void":
      return (
        <p className={cn(muted, "text-void")}>
          {p.settlement?.ruledOut ? "Ruled out · refunded" : `Didn't play · ${formatMoney(stakeCents)} refunded`}
        </p>
      );
    case "final-no-pick":
      return <p className={cn(muted, "text-void")}>Final · {p.settlement.hit.toUpperCase()} hit. You didn't pick this one.</p>;
  }
}

// The pick sheet's footer (STO-251): the status words its tiles can't carry. Null drops the footer row.
function compactFooter(p: Extract<StoryCardProps, { story?: unknown }>): React.ReactNode {
  const muted = "text-center text-xs leading-5 text-text-muted";
  switch (p.state) {
    case "ruled-out": return <p className={muted}>Ruled out</p>;
    case "void": return <p className={cn(muted, "text-void")}>{p.settlement?.ruledOut ? "Ruled out" : "Didn't play"}</p>;
    case "paused": case "price-delayed": return <Footer p={p} />;
    default: return null;
  }
}

function PickArea({ p }: { p: Extract<StoryCardProps, { story?: unknown }> }) {
  const { pick, prices } = p;
  const yes = prices?.yesCents ?? null;
  const no = prices?.noCents ?? null;
  const picked = pick?.side ?? null;
  switch (p.state) {
    case "open":
      return <PickButtons yesCents={yes} noCents={no} mode={p.busy ? "disabled" : "open"} onPick={p.onPick} />;
    case "picked":
      return <PickButtons yesCents={yes} noCents={no} picked={picked} />;
    case "price-delayed":
      // Keep showing the last price we have; "—" only when there never was one (STO-177).
      return <PickButtons yesCents={yes} noCents={no} mode="disabled" />;
    case "out-of-funds":
      return p.claim?.available ? (
        <Button variant="reward" shape="control" className="h-[50px] w-full" onClick={p.onClaim} disabled={p.claim.busy}>
          Spin to keep playing
        </Button>
      ) : (
        <PickButtons yesCents={yes} noCents={no} mode="disabled" />
      );
    case "ruled-out":
    case "paused":
      return <PickButtons yesCents={yes} noCents={no} picked={picked} mode="disabled" />;
    case "locked":
    case "live":
      return <PickButtons yesCents={yes} noCents={no} picked={picked} mode={picked ? "disabled" : "dimmed"} />;
    case "final-pending":
      // The game is over, so there is no price: once it ends Kalshi has no sellers and both asks read 100% (STO-197).
      return <PickButtons yesCents={yes} noCents={no} picked={picked} mode={picked ? "disabled" : "dimmed"} showPrices={false} />;
    case "won":
    case "lost":
      return <PickButtons yesCents={yes} noCents={no} picked={picked} mode="disabled" showPrices={false} />;
    case "void":
      return <PickButtons yesCents={null} noCents={null} picked={picked} mode="disabled" showPrices={false} />;
    case "final-no-pick":
      return <PickButtons yesCents={null} noCents={null} mode="dimmed" showPrices={false} />;
  }
}

const FRAME = "relative h-(--card-h) w-[300px] shrink-0 overflow-hidden rounded-card shadow-card";

export function StoryCard(props: StoryCardProps) {
  if (props.state === "loading") {
    // A card-shaped skeleton in the same frame and size. No spinner; static, so reduced motion needs nothing.
    return (
      <article aria-busy="true" aria-label="Loading storyline" data-state="loading" className={cn(FRAME, "bg-surface p-[7px]", props.className)}>
        <div className="flex h-full flex-col gap-3 overflow-hidden rounded-card-inner bg-surface">
          <Skeleton className="h-[184px] rounded-none bg-surface-2" />
          <div className="flex flex-col gap-3 px-4">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-16" />
            <Skeleton className="h-[50px]" />
          </div>
        </div>
      </article>
    );
  }

  const p = props;
  const { story } = p;
  const badge = badgeFor(p);
  const gray = p.state === "ruled-out" || p.state === "void";
  const post = POST_TIPOFF.includes(p.state);

  return (
    <article
      data-state={p.state}
      aria-busy={p.busy || undefined}
      aria-label={`${story.playerName}, ${story.lineLabel}`}
      className={cn(FRAME, gray && "grayscale", p.className)}
      style={{ backgroundImage: `linear-gradient(135deg, ${story.primaryColor}, ${story.secondaryColor})`, padding: 7 }}
    >
      <div className="flex h-full flex-col overflow-hidden rounded-card-inner bg-surface">
        <PlayerArt art={story} hook={story.hook} hookIcon={story.hookIcon} badge={badge && <StatusBadge {...badge} />} />
        <div className="flex min-h-0 flex-1 flex-col gap-2 px-4 pt-3 pb-3">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display text-[28px] leading-none font-extrabold text-text uppercase">{story.lineLabel}</span>
            <GameStatus p={p} />
          </div>
          {p.statRow && post && <p className="text-[13px] font-semibold text-text-3">{p.statRow}</p>}
          <p className="line-clamp-5 text-sm leading-5 text-text-2">{story.blurb}</p>
          <div className="flex-1" />
          <PickArea p={p} />
          {/* Two lines tall on every card, so the longest footer (Out of funds, claimed) never moves the buttons. */}
          {p.compactFooter ? (() => {
            const f = compactFooter(p);
            return f ? <div className="min-h-10">{f}</div> : <div className="h-1" />;
          })() : <div className="min-h-10"><Footer p={p} /></div>}
        </div>
      </div>
      {/* The sheen covers the whole card, text included (design.md §3). Contrast is tested with it on (STO-151). */}
      <div aria-hidden="true" className="sheen pointer-events-none absolute inset-0" />
    </article>
  );
}
