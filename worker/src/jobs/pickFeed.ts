// The Discord pick feed (STO-57): post each new pick to the picks channel, once.
//
// - Polls (Michael's call, Dec 10): every run looks for picks with no pick_feed_posts row. Picks are written by
//   place_pick in Postgres and only the worker calls Discord (ADR-003), so the worker has to go and find them.
// - Exactly once: a pick is recorded in pick_feed_posts only after Discord accepts the message, and the scheduler's
//   advisory lock means one copy runs at a time. A failed post records nothing, so the next run tries again.
//   The only duplicate left is the worker dying in the moment between Discord's answer and the insert.
// - Never touches the pick: the feed reads picks and writes only its own table.
// - Quiet when idle: the flag, the webhook and "anything to post?" are checked before withRun, so a run with nothing
//   to do writes no pipeline_runs row (it runs every minute).
// - Kill switch: the discord_pick_feed flag, read every run. Unsetting DISCORD_PICKS_WEBHOOK_URL also stops it.

import type { Db } from "../lib/db.js";
import { withRun } from "../lib/db.js";
import { flagOn } from "../lib/config.js";
import { pickFeedText, type FeedPick } from "../lib/pickFeedText.js";
import { resolveSlateDate } from "./ingest.js";

export const JOB = "pick_feed";
export const FLAG = "discord_pick_feed";

/** Sends one message to the picks channel. Resolves false when Discord didn't accept it; never throws. */
export type PostPicks = (content: string) => Promise<boolean>;

export type PickFeedResult =
  | { status: "off"; reason: string }
  | { status: "idle" }
  | { status: "ok"; posted: number }
  | { status: "post_failed"; waiting: number };

/** Unposted picks, oldest first, no older than pick_feed_max_age_minutes, at most pick_feed_max_per_post. */
async function pending(db: Db): Promise<(FeedPick & { id: string })[]> {
  const { rows } = await db.query<{ id: string; display_name: string; title: string; side: "yes" | "no";
    price_cents: number; stake_cents: number; balance_after_cents: string }>(
    `select p.id, pr.display_name, m.title, p.side::text as side, p.price_cents, p.stake_cents,
            -- Everything in the wallet up to and including this pick's stake row. Cut by ledger id, not created_at:
            -- created_at is when a transaction started, so a payout from a settlement that began before the pick but wrote
            -- after it would count. A credit-funded pick has no stake row; it falls back to created_at.
            (select coalesce(sum(le.amount_cents), 0) from ledger_entries le
              where le.wallet_id = p.wallet_id
                and coalesce(le.id <= (select max(s.id) from ledger_entries s where s.pick_id = p.id and s.type = 'pick_stake'),
                             le.created_at <= p.created_at)) as balance_after_cents
       from picks p
       join profiles pr on pr.user_id = p.user_id
       join markets m on m.id = p.market_id
      where not exists (select 1 from pick_feed_posts f where f.pick_id = p.id)
        and p.created_at > now() - make_interval(mins => config_int('pick_feed_max_age_minutes'))
      order by p.created_at, p.id
      limit config_int('pick_feed_max_per_post')`);
  return rows.map((r) => ({ id: r.id, displayName: r.display_name, title: r.title, side: r.side, priceCents: r.price_cents,
    stakeCents: r.stake_cents, balanceAfterCents: Number(r.balance_after_cents) }));
}

export async function runPickFeed(db: Db, post: PostPicks | null): Promise<PickFeedResult> {
  if (!post) return { status: "off", reason: "DISCORD_PICKS_WEBHOOK_URL not set" };
  if (!(await flagOn(db, FLAG))) return { status: "off", reason: `${FLAG} flag is off` };
  const picks = await pending(db);
  if (!picks.length) return { status: "idle" };

  return withRun(db, JOB, await resolveSlateDate(db), async () => {
    if (!(await post(pickFeedText(picks)))) return { status: "post_failed", waiting: picks.length } as const;
    await db.query(`insert into pick_feed_posts (pick_id) select unnest($1::uuid[]) on conflict do nothing`, [picks.map((p) => p.id)]);
    return { status: "ok", posted: picks.length } as const;
  });
}
