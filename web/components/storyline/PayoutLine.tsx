import { formatBalance, formatMoney, payoutCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Side } from "./PickButtons";

// Why: the footer line under the pick buttons (design.md §3, §4). Payouts come from the shared payoutCents rule,
// never recomputed here. After a pick it shows the price and stake the server confirmed (from `place_pick`), not
// the ones on screen, so the caller passes both. It leaves out the side and the price: the pressed button already
// shows them, so the line says only what was staked and what it pays (STO-174). Low balance wins over the payout
// line: "Status beats balance" is the card's job, so that variant only appears on open cards (STO-43).
export type PayoutLineProps =
  | { variant: "before"; stakeCents: number; yesCents: number; noCents: number; className?: string }
  | { variant: "after"; side: Side; priceCents: number; stakeCents: number; className?: string }
  | { variant: "low-balance"; balanceCents: number; claimCents: number; claimAvailable: boolean; className?: string };

export function PayoutLine(props: PayoutLineProps) {
  const base = "text-center text-xs leading-5 text-text-muted";
  switch (props.variant) {
    case "before": {
      const { stakeCents, yesCents, noCents } = props;
      return (
        <p className={cn(base, props.className)}>
          {formatBalance(stakeCents)} pick · YES pays {formatMoney(payoutCents(yesCents, stakeCents))} · NO pays{" "}
          {formatMoney(payoutCents(noCents, stakeCents))}
        </p>
      );
    }
    case "after": {
      const { side, priceCents, stakeCents } = props;
      return (
        <p className={cn(base, "font-semibold", side === "yes" ? "text-yes-text" : "text-no-text", props.className)}>
          {formatBalance(stakeCents)} pays {formatMoney(payoutCents(priceCents, stakeCents))} if it hits
        </p>
      );
    }
    case "low-balance": {
      // When the claim is available, a gold button replaces the pick buttons, so there is nothing to add here.
      if (props.claimAvailable) return <p className={cn(base, props.className)}>&nbsp;</p>;
      return (
        <p className={cn(base, props.className)}>
          You have {formatBalance(props.balanceCents)}. Your next {formatBalance(props.claimCents)} unlocks tomorrow.
        </p>
      );
    }
  }
}
