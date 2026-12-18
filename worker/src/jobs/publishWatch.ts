// The publish watch (STO-202): one alert if a game day still has no cards at noon ET.
//
// The hourly catch-up (story, curate, publish every hour until 6 PM) waits quietly while Kalshi hasn't listed props, so without
// this a day that never gets props would make no noise at all. Runs once a day on its own schedule (publish_watch_schedule_et);
// the schedule is the "by when" setting. Each run says in its outputs whether it alerted, so a second run the same day (a deploy
// overlap, a by-hand run) stays quiet. A day with no games, or with cards, never alerts.

import { withRun, type Db } from "../lib/db.js";
import { alertText } from "../lib/alertText.js";
import type { Alert } from "../lib/alert.js";
import { LEAGUE, resolveSlateDate } from "./ingest.js";
import { loadOpenMarkets } from "./stories.js";

export const JOB = "publish:watch";

export type PublishWatchResult =
  | { state: "published"; cards: number }
  | { state: "no_games" }
  | { state: "empty"; games: number; openProps: number; alerted: boolean };

export async function runPublishWatch(db: Db, opts: { alert: Alert; date?: string }): Promise<PublishWatchResult> {
  const slateDate = await resolveSlateDate(db, opts.date);
  return withRun(db, JOB, slateDate, async () => {
    const { rows: [c] } = await db.query<{ cards: number; games: number; alerted: number }>(
      `select (select count(*)::int from cards where slate_date = $1) as cards,
              (select count(*)::int from games where league = $2 and slate_date = $1) as games,
              (select count(*)::int from pipeline_runs where job = $3 and slate_date = $1 and status = 'ok' and outputs->>'alerted' = 'true') as alerted`,
      [slateDate, LEAGUE, JOB]);
    if (c!.cards > 0) return { state: "published", cards: c!.cards } as PublishWatchResult;
    if (c!.games === 0) return { state: "no_games" } as PublishWatchResult;

    const openProps = (await loadOpenMarkets(db, slateDate)).length;
    if (c!.alerted > 0) return { state: "empty", games: c!.games, openProps, alerted: false } as PublishWatchResult;

    await opts.alert(alertText({
      severity: "warning", job: JOB,
      headline: `${JOB}: no stories published yet for ${slateDate} (${c!.games} game${c!.games === 1 ? "" : "s"} on the slate, ${openProps} open props)`,
      note: openProps === 0
        ? "Kalshi hasn't listed props for a game that hasn't tipped yet. The hourly catch-up keeps trying until 6 PM ET; nothing to do unless they never list."
        : "Props are listed, so something in the chain is failing: check pipeline_runs for today's story, curate and publish runs. The hourly catch-up retries until 6 PM ET; " +
          "by hand: npm run job -- context:espn, then story, curate, publish.",
    }));
    return { state: "empty", games: c!.games, openProps, alerted: true } as PublishWatchResult;
  });
}
