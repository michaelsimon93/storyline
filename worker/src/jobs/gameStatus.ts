// The game-status poll (STO-199). Keeps games.status fresh while games are on, so cards read Live and Final within a
// couple of minutes (STO-197) instead of waiting for the next ingest, which runs every 2 hours and stops at 10 PM ET.
//
// - Only games.status (and updated_at). Tip-off times, matchups and markets stay ingest's job.
// - Only games that have tipped off and aren't over: scheduled or in progress, tip-off in the past. With none, the run
//   makes no ESPN call, so running it all day costs one cheap query per run.
// - Only moves a game forward: never back to scheduled, and never out of final, canceled or postponed. Once a game is
//   over, only ingest (or a person) changes it.
// - The slate day is storyline_today() (03:00 ET rollover), so a game that ends after midnight still goes final. A game
//   still in progress at 03:00 is not polled again (rare; on the Nits list).
// - Matches ESPN's event to our game by the event id ingest stored in external_ids (ADR-021).

import type { Db } from "../lib/db.js";
import { withRun } from "../lib/db.js";
import * as espn from "../sources/espn.js";
import type { EspnGame } from "../sources/espn.js";
import { LEAGUE, resolveSlateDate } from "./ingest.js";

export const JOB = "game_status";

export interface GameStatusSummary {
  slate_date: string;
  /** Games that have tipped off and aren't over yet: the ones this run asked ESPN about. */
  active: number;
  /** "BOS @ NYK: scheduled → in_progress", one per game whose status changed. */
  changed: string[];
  /** Active games ESPN's scoreboard didn't list (or that have no ESPN event id). Their status is left alone. */
  missing: string[];
}

export type GetGames = (isoDate: string) => Promise<EspnGame[]>;

export async function runGameStatus(db: Db, opts: { date?: string; getGames?: GetGames } = {}): Promise<GameStatusSummary> {
  const getGames = opts.getGames ?? espn.getGames;
  const slateDate = await resolveSlateDate(db, opts.date);
  return withRun(db, JOB, slateDate, async () => {
    const { rows } = await db.query<{ id: string; status: string; espn: string | null; label: string }>(
      `select g.id, g.status::text as status, x.external_id as espn, a.abbr || ' @ ' || h.abbr as label
         from games g
         join teams h on h.id = g.home_team_id
         join teams a on a.id = g.away_team_id
         left join external_ids x on x.game_id = g.id and x.source = $3 and x.kind = 'game'
        where g.slate_date = $1::date and g.league = $2::league
          and g.status in ('scheduled', 'in_progress') and g.tip_off_at <= now()
        order by g.tip_off_at, label`,
      [slateDate, LEAGUE, espn.SOURCE]);
    const summary: GameStatusSummary = { slate_date: slateDate, active: rows.length, changed: [], missing: [] };
    if (!rows.length) return summary;

    // One scoreboard call covers the slate. fetchJson's own retries apply; a failed run is alerted and the next one tries again.
    const listed = new Map((await getGames(slateDate)).map((g) => [g.eventId, g.status]));
    const updates: { id: string; status: string }[] = [];
    for (const r of rows) {
      const now = r.espn ? listed.get(r.espn) : undefined;
      if (!now) { summary.missing.push(r.label); continue; }
      // Never back to scheduled: ESPN's delay statuses (and any name we don't know) read as scheduled, and a delayed game
      // that already started must stay Live, not flip to Locked and back (STO-199 review).
      if (now === r.status || now === "scheduled") continue;
      updates.push({ id: r.id, status: now });
      summary.changed.push(`${r.label}: ${r.status} → ${now}`);
    }
    if (updates.length) {
      // The status guard repeats the select's: a game that went final in between (an ingest run) is not reopened.
      await db.query(
        `update games g set status = u.status::game_status, updated_at = now()
           from jsonb_to_recordset($1) as u(id uuid, status text)
          where g.id = u.id and g.status in ('scheduled', 'in_progress') and g.status::text <> u.status and u.status <> 'scheduled'`,
        [JSON.stringify(updates)]);
    }
    return summary;
  });
}
