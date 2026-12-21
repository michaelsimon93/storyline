# Storyline v1 — Product Spec

**Owner:** Michael Simon · **Formerly:** Units · **Drafted:** Nov 13, 2026 · **Status:** Approved for build

---

## 1. Overview

**What it is:** A daily, curated set of NBA player-prop cards built on Kalshi prediction markets. Each card is one player, one stat, one line, a short "why care" blurb, and live Yes/No prices. Users swipe through the cards and make play-money picks.

**Who it's for:** Michael and close friends. No sign-in, no real money.

**Feel:** Like a prediction market, not a sportsbook or DFS app. Prices are probabilities, the choices are Yes/No, and nothing on the card says "over/under".

**Definition of done (v1):**
1. A user opens the link and lands on today's curated cards.
2. Each card shows the player, a description (stat + line + blurb), and Yes/No selections with real-time prices.
3. A user can make a pick.
4. A user can swipe through all of today's cards.
5. A user can view their picks and see how they resulted.
6. The Leaderboard ranks users by Return, Wins or Volume (STO-236, STO-267). The list view was removed to keep the card above the tab bar on phones (STO-185) and returns after v1.
7. Users have a play-money bankroll: $100 to start, $5 per pick.
8. Users set a display name on first visit.

**Release plan**

| Release | Scope | Goal |
|---|---|---|
| **v1 — core loop** | Curation pipeline, cards (Open / Out / Locked / Settled), $5 picks, settlement, My Picks, $100 starting balance, daily claim (a spin for $5 to $100 since STO-247), display name, waiting state, carousel, events logging | See real progress fast; friends picking on real cards |
| **v1.1 — retention** | Live stat progress on cards, "price moved" prompt | Reasons to come back daily and during games |
| **v2+** | Login, onboarding, consensus split, share my picks, where to watch, cash out, user-set wager/line, admin dashboard | — |

**Architecture rule:** v1 is built so v1.1 *adds* to it and doesn't change what's there. The data model includes v1.1's fields and states from day one (see §9 groundwork). Sections below tag v1.1 items explicitly.

---

## 2. Data sources

These are v1's sources, not a fixed list. Markets, context and curation each sit behind one interface, so more sources can be added (ADR-024).

| Source | Used for | Access |
|---|---|---|
| **Kalshi** public REST API (`external-api.kalshi.com/trade-api/v2`) | Prop markets, live prices, results | No API key for market data. Rate-limited (we got a 429 after ~4 quick calls). |
| **ESPN** site API (undocumented) | Schedule and tip-off times, game logs, splits, box scores, injuries, news | No key. Undocumented, so it can change without notice. Accepted risk for v1. |

**Kalshi series in scope:** `KXNBAPTS` (points), `KXNBAREB` (rebounds), `KXNBAAST` (assists), `KXNBA3PT` (threes), `KXNBAPRA` (pts+reb+ast).

**Key facts about the data (checked live on Nov 13):**
- Props are **ladders of binary markets** (e.g., "Wembanyama: 20+ / 25+ / 30+ / 35+ points"), each a separate Yes/No contract.
- Volume: about 2,000 prop markets across 9 games and 121 players on a typical night.
- Kalshi does **not** provide tip-off time. Its `occurrence_datetime` is roughly when the game ends. ESPN is the source for tip-off.
- Kalshi settles player props with `result` = `yes`, `no`, or `scalar` (a DNP or cancellation, settled at a "fair price").

**Player matching (Kalshi ↔ ESPN):**
- Match on normalized player name + team. Strip suffixes (Jr., III) and accents.
- Persist each match in a `player_map` table so matching happens once.
- Requires a team-abbreviation map (ESPN `NY/GS/UTAH/NO` ↔ Kalshi `NYK/GSW/UTA/NOP`, etc.).

**Acceptance criteria**
- [ ] Unmatched players are logged and excluded from curation. They are never silently dropped without a log entry.
- [ ] A failed ESPN response (bad shape or non-200) is logged with an alert, and that day's curation still publishes, with fewer facts (ADR-024 rule 7): ESPN signals from the last successful pull (dated), then X stories and attributed reporting, then market facts alone.

---

## 3. Daily curation and blurb pipeline (fully automated)

Runs each morning so the day's storylines are live **by 7:00 ET** (publish 6:50; STO-194), because the product is a morning read. Kalshi opened the Dec 6 2026 props around 3:40–4:00 ET (one day observed). Kalshi doesn't list at a fixed time (Dec 11: ~10:25 ET), so if the early run publishes nothing, ingest, the ESPN pull, story, curate and publish run again every hour until 18:50 ET (STO-202). Those retries do nothing once the day has cards, and wait silently while no props are listed for a game that hasn't tipped. A noon check alerts once if a game day still has no cards. It must also publish before the first tip-off of the day, which matters for weekend afternoon games.

**Steps** (stories first, then markets: ADR-024)
1. **Discover:** for every player on today's slate who isn't listed Out or Doubtful (or with an injury status we don't recognise; the one rule is `isWontPlay` in `worker/src/domain/injuryStatus.ts`), collect signals from the discover-stage context sources. ESPN: last 5–10 games, home/away split, season series vs. opponent, teammate injuries, recent news, run through story detectors (today: hot streak, back from injury, backup stepping in; revenge game and others are planned). X (via one slate-wide Grok search, behind its flag): the storylines fans and reporters are talking about.
2. **Story candidates:** group each player's signals into stories: the angle, the stat it's about, the signals behind it, and a rough score.
3. **Match:** walk the candidates by score. For each story, look for an open market on that player and stat with a strike in the **price band (default 25–75%)** and a bid/ask spread ≤ 5¢. No market → log it as "no market" and move to the next story. Stop at a shortlist of ~50 matched stories.
   - No starters-only rule. Kalshi only lists props for rotation players (about 13 per game), so a deep-bench story drops out here for lack of a market.
4. **Enrich:** run the enrich-stage context sources on the shortlist only (X buzz and late news per player, behind its flag).
5. **Rank, curate and write (Claude API):** Claude ranks the shortlist by "why should a fan care?" using ESPN facts and X buzz, chooses the final **N cards** (default **N = 10**, configurable), picks **the strike that best fits each story** from the in-band ladder (ADR-014), and writes a blurb that cites signal IDs. Rules:
   - At most 1 card per player
   - Spread across games and stat types
   - Favor the strongest storylines
6. **Validate:** check each blurb, and regenerate any that fail (see criteria below).
7. **Publish:** cards go live immediately. There's no review queue in v1. Michael reviews the published cards and gives feedback afterward.

**Blurb rules**
- ≤ 200 characters.
- **Every claim is grounded:** the model receives facts with IDs (stats *and* news: suspensions, injury returns, trades, matchups) and must cite the fact ID behind each claim. A validator rejects uncited claims. A number isn't required; "back from suspension" is a valid storyline (ADR-014).
- **Reporting from X is attributed:** a claim from a post by an approved account names the source and links the post ("Per Shams, he's back tonight"). Posts from accounts not yet approved can shape ranking but never appear in a blurb. Michael approves accounts as they first show up (ADR-024).
- Written about the player and the stat's storyline, not as betting advice. No "lock", "hammer", "smash".
- Tone: punchy, fan-first, entertaining.

**Acceptance criteria**
- [ ] The pipeline publishes N cards by 7:00 ET on a normal game day without manual steps.
- [ ] Every blurb is ≤ 200 characters, and every claim cites a fact ID present in its source context.
- [ ] Each card's line is within the price band at publish time.
- [ ] No two cards share a player.
- [ ] Each run stores its inputs (candidates + context) and Claude's outputs, so Michael's feedback can be traced to what the model saw.
- [ ] On a day with no NBA games, the pipeline does nothing and the app shows "No games today."

---

## 4. Card and pick experience

**Card contents**
- Player name, team vs. opponent, tip-off time (local)
- Stat + line, e.g. **"30+ points"**
- Blurb
- Two buttons: **Yes 43%** · **No 58%**, priced at the Yes ask and No ask. They don't need to sum to 100%, the same as on an exchange.
- Payout line under each button: **"$5 → $11.63"** (= $5 ÷ ask price)
- Optional: player headshot (ESPN)

**Line vs. price**
- The **line is locked at publish.** Everyone picks on the same strike for the whole day.
- **Prices update live** from our cache (see §8).

**Navigating the storylines**
- Swiping moves to the next or previous card, like flipping through a pack. **Swiping never makes a pick.**
- The storylines are an **infinite carousel** with an **end card** between the last card and the first (see `docs/design.md` §3). Swiping past the end card goes back to the first card.

**Making a pick**
- Tap Yes or No to place a **$5 pick** at the current ask.
- One pick per card per user. Picks are **final** (no cancel or edit), just like a trade. Cash-out comes later (see §9).
- The server prices each pick from its latest cached ask at the moment of submission, not from what the client displayed. The confirmation always shows the price the user actually got.
- *(v1.1)* If the server price has moved **more than 3 percentage points** from the price shown, the user sees "Price moved to 49% — still in?" before the pick is placed.
- Picks lock at **tip-off**, using ESPN's *current* start time, so a postponed game moves its lock time with it.
- A game **postponed to another night** is a new game on that night's slate, with its own markets. The original game's cards and picks stay where they are and are voided by Kalshi's result like any other void (STO-32).
- Picks also stop as soon as **ESPN reports the game in progress or final**, even if the scheduled tip-off hasn't passed (early starts, stale schedules). Cards with their own lock time (future in-game cards) follow that time instead.
- A card is **Out** while its market isn't trading (market `status` other than `open`; each provider's words are mapped to ours, ADR-021). Ingest only lists open markets, so **the price poller refreshes status for every carded market**, whatever its Kalshi status (STO-9). If polls fail, the stale-price check is the backstop.
- A **final or canceled** game locks every card, including in-game cards with their own lock time.

**Card states**

| State | When | What the card shows |
|---|---|---|
| **Open** | Published, before tip | Live Yes/No prices + payout lines; pick buttons enabled (or the user's pick, if made) |
| **Out** | Player listed **Out** by ESPN, or Kalshi market paused, before tip | "Ruled out". New picks disabled. Existing picks stay **Locked** and are resulted by Kalshi like any other pick (a DNP comes back `scalar`, so it voids with a refund). If ESPN lifts the Out status before tip, the card reopens. |
| **Locked** | After tip-off (v1) | "Locked" + the user's pick, if any |
| **Live** *(v1.1)* | ESPN says the game is in progress | Replaces Locked: the card opens on its **stats side** (score, quarter, the player's progress toward the line, a few box-score stats), with the story one flip away. Shown to everyone, pick or not. See "Live stats" below. |
| **Final, result pending** | ESPN says the game is final and Kalshi has no result yet (`final_pending` in `card_feed`). A market that is only `closed` doesn't count: Kalshi can stop trading before the game ends. | Badge "Final", footer "Result pending"; pick buttons as in Locked (design §3) |
| **Settled** | Kalshi result in | Final stat + outcome (Won / Lost / Void) for the user's pick |

- *(v1.1)* Live stats come from ESPN game summaries. The worker polls them about every 60 seconds per in-progress game.

**Live stats** *(v1.1, STO-23; design in `docs/design.md` §3 and §6; storage in ADR-029)*
- **One side story, the other stats.** A card always has a story side and a stats side. Before tip-off it opens on the story; once the game is live it opens on the stats side, and the flip button shows the story. A pre-game stats side (e.g. last 5 games) isn't designed yet, so until then the flip button is hidden before tip-off.
- **What the stats side shows:** the scoreboard (both teams' scores, "LIVE" over the quarter), the player's progress toward the line ("18 OF 25 PTS", "7 to go"), a meter, and four box-score stats chosen by the card's stat:

| Card stat | Box stats |
|---|---|
| Points | MIN · FG · 3PT · AST |
| Rebounds | MIN · PTS · OREB · BLK |
| Assists | MIN · PTS · FG · REB |
| Threes | MIN · PTS · 3PT · FG |
| Points + rebounds + assists | MIN · PTS · REB · AST |

  Always minutes, plus points on any line that isn't points (Michael, Dec 18). Threes cards show 3PT made-attempted ("7-14"), not attempts alone, even though the made count repeats the meter (Michael, Dec 20). PRA's value is summed from points, rebounds and assists; threes made is the first half of ESPN's "3PT" ("4-9" → 4).
- **Progress wording:** short of the line, "N to go" (= line − value) for a YES pick or no pick, "N to spare" (= line − value − 1, since "12+" hits at 12) for a NO pick. Once the line is reached, nothing (the meter shows it). The scoreboard shows ESPN's game clock as of the last poll, which runs every 15 seconds during games (Michael, Dec 20, STO-264): it steps, but never shows a time that wasn't true. No clock at breaks or once final. (A clock ticking in the browser was rejected: the NBA clock stops for every foul and timeout, so it would run ahead and snap back.) Breaks read HALF, END Q3, OT, 2OT.
- **No stats yet** (tip-off just happened, or ESPN hasn't posted the box score): the card stays on the story side with no flip button, as Live does today.
- **Stale:** if the game's stats were last checked (`game_live.checked_at`) longer ago than `live_stats_stale_seconds` (an `app_config` row, 180), the stats side shows "Updated 9:42 PM" and keeps the last numbers.
- **Hasn't played yet:** ESPN lists him with no stats (or doesn't list him at all: no `player_live` row). During a game ESPN marks a player who hasn't checked in as did-not-play (verified Dec 18, OKC @ CHA), so that flag can't mean scratched. **Not playing** comes only from ESPN's Out status (the same one behind Ruled out): "Not playing · $5 back when the game settles" for a picker, "Not playing" otherwise. We still never void picks ourselves; Kalshi's result decides.
- **ESPN corrections** can move a number down (a rebound taken away). The card shows what ESPN says now; the meter can move backwards.
- **Final:** the scoreboard reads FINAL, the loser's score is muted, and the meter and box stats freeze at ESPN's final numbers. The footer follows the result states (Won, Lost, Result pending, Final no pick).
- **My Picks:** tapping a pick opens its card in the pick sheet on the same stats side, live during the game and frozen at the final numbers after (Michael, Dec 19). The pick cells' ring and progress line come later (design.md §6).
- A `live_stats` flag (ADR-018) turns the poller and the stats side off together; off, Live cards look as they do today. The first stats side a user sees on a page logs `flag_exposure`.
- **We never void picks ourselves.** "Out" only blocks new picks. Every result comes from Kalshi, so if a player listed Out ends up playing, his picks settle on what actually happened.

**Before storylines are published**
- The app's "day" rolls over at **03:00 ET** by default (`storyline_day()`; the hour is an `app_config` value, STO-48). The daily claim uses the same day. From then until today's cards publish, the card area shows a waiting state instead of an empty screen:
  - Headline: **"Today's storylines are on the way"** (no publish time in the copy, so it survives schedule changes)
  - Today's slate from ESPN: e.g. "9 games tonight · first game 7:00 PM"
  - The daily claim stays reachable: the header's balance pill glows gold while the grant is claimable (`docs/design.md` §6), so the visit is worth something even before the cards arrive
- If the pipeline fails or runs late, the same state remains, with the copy changed to "Today's storylines are running late" (exact copy in `docs/design.md` §3). It never shows an error or a blank screen.
- On no-game days: "No games today. Back tomorrow."

**Acceptance criteria**
- [ ] Between the day rollover and publish, every visitor sees the waiting state with today's game count and first game time.
- [ ] Yesterday's cards are no longer shown as "today's" after the day rollover. They remain visible in My Picks.
- [ ] If cards haven't published by 12:00 ET, the copy switches to the "running late" version.
- [ ] The card's line never changes after publish.
- [ ] Prices are assumed current: a card always shows its last price and can be picked. If an open card's price is older than `max_price_age_seconds` (15 minutes), its buttons are disabled and it shows "Last updated 2:45 PM ET" (STO-177).
- [ ] A pick submitted after tip-off is rejected by the server, even if the client still shows the card as open.
- [ ] A user with a balance under $5 can view all cards, but the pick buttons are disabled. The message points to the daily claim: "Spin to keep playing" if it's available, otherwise when the next one unlocks (`docs/design.md` §3).
- [ ] Swiping past the last card shows the end card, and swiping past the end card shows the first card. Swiping back from the first card shows the end card.
- [ ] When ESPN lists a carded player as Out, the card switches to "Ruled out" within 5 minutes and rejects new picks. Existing picks are untouched until Kalshi settles.
- [ ] *(v1.1)* During a game, a Live card's stat is never more than 2 minutes behind ESPN.
- [ ] *(v1.1)* A Live card opens on the stats side once stats exist, and the flip shows the story; with no stats yet it stays on the story side with no flip button.
- [ ] *(v1.1)* Each card stat shows the box stats in the table above, and the progress line matches the pick's side ("to go" for YES or no pick, "to spare" for NO).
- [ ] *(v1.1)* Stats older than `live_stats_stale_seconds` show "Updated" with the time instead of looking current.
- [ ] *(v1.1)* With `live_stats` off, Live cards look as they did before v1.1 and the worker makes no summary calls.
- [ ] *(v1.1)* If the price moved more than 3 points, the pick isn't placed until the user confirms.

---

## 5. Bankroll (play money)

| Rule | Value |
|---|---|
| Starting balance | **$100** on first visit |
| Pick size | **$5 fixed** (user-chosen amounts in v2/v3) |
| Daily claim | **A spin for $5 to $100** (STO-247, ADR-028): the server picks the amount by weight inside `claim_daily()` ($5 60 / $10 22 / $15 9 / $25 5 / $50 3 / $100 1, about $10.30 a day on average; weights in `claim_spin_odds`), and the wheel animates to it. Once per storyline day, any time that day. Opens at the day rollover (03:00 ET by default) and expires at the next one. Unclaimed claims don't carry over. Not on the storyline day the user signed up: they already have the full $100 (Michael, Dec 9). `claim_daily()` pays it; `claim_status()` tells the UI. |
| Out of funds | User can browse but can't pick until they have ≥ $5. The daily claim is the way back in. |

**Payout math (Kalshi-style):** a $5 pick at ask price *p* buys 5/*p* contracts. Each contract pays $1 if it wins. Shown before a pick as "$5 pick · YES pays $8.62 · NO pays $11.90" (`docs/design.md` §4).
- Win: credit $5 ÷ *p* (e.g., $5 at 43% → **$11.63**)
- Loss: $0
- Void (DNP or cancellation): refund $5
- Kalshi trading fees are ignored.

**Money is stored as integer cents.** A $5 pick is 500 cents. Payout = round(500 ÷ price) cents, using one rounding rule everywhere. No floating-point math on money.

**Ledger design:** the balance is the **sum of an append-only ledger**. It is never stored as a single number that gets overwritten.

| Entry type | Amount |
|---|---|
| `signup_grant` | +100 |
| `daily_grant` | +5 to +100 (the spin) |
| `pick_stake` | −5 |
| `pick_payout` | +5/p |
| `pick_refund` | +5 |
| `adjustment` | ± (for re-resulting) |

**Why:** corrections and re-resulting become a new reversing entry, so every balance can be explained line by line. This is what the future admin dashboard will rely on.

**Acceptance criteria**
- [ ] A new ID gets exactly one `signup_grant`.
- [ ] The daily claim can be collected only once per storyline day, and an unclaimed one can't be collected after the next rollover.
- [ ] The daily claim can't be collected on the storyline day the user signed up; the first one opens at the next rollover.
- [ ] The spin prompt is visible and obvious while a grant is claimable.
- [ ] The spin's amount is picked by the server, by weight, in the same transaction as the ledger row; nothing the client sends changes it.
- [ ] The wheel shows every amount the server can pay (from `claim_status().wheel_cents`) and lands on a slice showing the amount paid. Under reduced motion it doesn't turn.
- [ ] A pick and its `pick_stake` entry are written in a single transaction. A pick never exists without its stake, and vice versa.
- [ ] The balance can never go below $0.

---

## 6. Resulting

- **Kalshi's `result` is the source of truth.** We do not grade results from box scores ourselves.
- A settlement job runs every minute (STO-19; an `app_config` row) from first tip-off until every picked market is finalized. It checks only markets that have picks.
- Yes-markets can **settle mid-game** when the line is reached. The UI should show that win immediately.
- A game-status poll runs every 2 minutes (STO-199; an `app_config` row). While a game on the slate has tipped off and isn't over, it reads ESPN's scoreboard and updates `games.status`, so cards read Live and then Final within minutes. It only moves a game forward: it never reopens a final, canceled or postponed game.

**Pick states:** `Open` → `Locked` (tip-off) → `Won` / `Lost` / `Void`

| Kalshi result | Our state | Ledger |
|---|---|---|
| `yes` | Yes picks Won, No picks Lost | payout to winners |
| `no` | No picks Won, Yes picks Lost | payout to winners |
| `scalar` | Void ("Didn't play") | refund $5 |

**Acceptance criteria**
- [ ] Picks are settled within 10 minutes of Kalshi finalizing the market.
- [ ] Settlement is idempotent: running the job twice never pays out twice.
- [ ] A void is excluded from W/L record display.

---

## 7. Identity, My Picks, and placeholders

**Display name:** on first visit, before seeing cards, the user enters a display name: 4–20 letters, numbers or underscores, unique without regard to case, and permanent for now (STO-207; rules in `docs/design.md` §5). That's the only step; there's no other onboarding (onboarding arrives with login). Names exist now so the v2 leaderboard and social features have someone to show.

**Identity:** on first visit, the app silently creates a **Supabase anonymous user**. The user sees no login; they just enter a display name. Why this instead of a homemade cookie ID:
- The ID is a real user to the database, so database security rules can enforce "you can only see and place your own picks". A homemade ID couldn't do that.
- When login arrives in v2/v3, the anonymous account can be **upgraded in place**: the same user keeps their picks, balance, and name, with no migration.
- Clearing browser data still creates a new user with $100, which is accepted for v1.

**My Picks screen**
- Shows today's picks first, then past picks.
- For each pick: player, line, side, price at pick, state, and payout.
- Shows the current balance and the W–L record.
- Tapping a pick opens its sheet (STO-251, design.md §6): the story card as it is now, what was staked and came back, and when the pick was made.

**Leaderboard** (STO-236, STO-267): ranks everyone with a won or lost pick by Return, Wins (won picks) or Volume (stakes on settled picks), all-time, one tab each (design.md §6).

**Acceptance criteria**
- [ ] The user's ID survives a page reload and a browser restart.
- [ ] My Picks reflects a newly placed pick without a manual refresh.
- [ ] Tapping any pick, from any day, opens its story card with a Return that matches the My Picks total's math.

---

## 8. Architecture constraints

- **Only the worker calls Kalshi, ESPN, and Claude.** The web app reads only from Supabase.
- A **price poller** refreshes today's published-card markets every 30–60s and writes to the cache. It respects rate limits with backoff on 429s.
- Times are stored in UTC and the business rules are applied in ET (the storyline day, which also bounds the daily claim).
- Every scheduled job (curation, price poller, live-stats poller, settlement) logs its runs and failures.
- *(v1.1)* The **live-stats poller** reads ESPN's game summary for each game on the slate that is in progress, every 15 seconds (STO-264), and writes the score, the game clock and the carded players' stats to `game_live` and `player_live` (ADR-029). The app gets them through Realtime like prices.

**Blurb feedback loop:** Michael gives feedback on published cards in conversation with Claude. That feedback is captured in `blurb-style-guide.md` in the repo, which the curation step includes in its prompt every day. Edit the guide and the next day's blurbs change. A feedback UI is a later iteration.

**Analytics (no third-party provider):**
- Use an `events` table in our own database: `user_id`, `event`, `card_id` (nullable), `props` (JSON), `created_at`.
- **Every `card_view` and `pick_placed` event must carry `card_id`.** Personalization (ADR-019) is built from what users saw as well as what they picked.
- `flag_exposure` (`flag`, `enabled`) whenever a feature flag changes what a user sees (ADR-018).
- Events logged in v1, chosen to show how users move through the product:
  - `app_open`
  - `card_view` (with deck position)
  - `card_swipe` (`direction`: next / previous; `from_position`, `to_position`)
  - `pick_placed` (card, side, price)
  - `tab_switch` (`from_tab`, `to_tab`)
  - `grant_claimed`, `claim_modal_shown`, `claim_modal_dismissed` (STO-22)
- Added in v1.1: `price_moved_prompt` (+ accepted/declined).
- Display names are visible to all users (needed for the leaderboard and for following friends later). Picks stay private in v1. Friends seeing each other's picks comes with the follow feature.
- **Leaderboard (STO-236):** each listed user's Return (settled net) is visible to all signed-in users, read only through `leaderboard(category)` (and its `leaderboard_return()` wrapper), which returns rank, display name and that category's number (Return, wins or Volume) and nothing else. Balances, picks and records stay private. You're listed once you have a won or lost pick.
- Analysis is plain SQL queries. There are no dashboards in v1.
- **Primary v1 signal is the morning read habit** (opens + how much of the pack gets viewed), not just picks. Units showed many fans read daily without picking. `card_view` carries the deck position so pack completion can be measured.

**Stack (decided Nov 13)**

| Layer | Choice | Why |
|---|---|---|
| Web app | **Next.js (App Router) + React + TypeScript** on Vercel, mobile-first, installable as a PWA | Two requirements: (1) **fast first visit**: the server sends the deck with today's cards already in it, then client components take over for swiping and live prices; (2) **link previews** for future sharing and growth features: server-rendered preview tags plus generated preview images. |
| UI | Tailwind + shadcn/ui; Embla Carousel for the deck | Embla has built-in looping and touch swiping for the infinite carousel. |
| Database + auth | **Supabase** (Postgres, anonymous auth, realtime) | One service covers data, identity, and live price push to open cards. |
| Pick placement | A Postgres function (`place_pick`) called via RPC | Checks the lock time, balance, and price, then writes the pick and its −$5 ledger entry in **one transaction**. No separate API server needed. |
| Worker | **Node + TypeScript** on Railway, always on | Runs curation, the price poller, and settlement. It's the only code that calls Kalshi, ESPN, or Claude. |
| Hosting | Vercel (web app), Railway (worker), Supabase (data) | — |

The web app and the worker are one repo with shared TypeScript types (`Card`, `Pick`, `LedgerEntry`).

**Rendering rule:** server components render what the user *sees first*. Client components handle what the user *touches*: the carousel, live prices, and pick buttons. Picks always go through the `place_pick` database function, not Next.js server actions, so the single-transaction guarantee doesn't depend on the framework.

**Performance target (first visit, mid-range phone on 4G):** today's first card is visible in under 1.5s.

*Decision history:* we first chose Vite + React (an app that runs entirely in the browser). We switched to Next.js once link previews and a fast first visit became requirements.

**Mobile:** iOS only, internal use, decided later. Nothing in v1 commits to an approach.

---

## 9. Out of scope for v1

- Login and accounts
- Real money
- User-chosen wager amounts
- List view (removed in STO-185; returns after v1). The Leaderboard ranks by Return, Wins and Volume only (STO-236, STO-267)
- Human review queue and admin dashboard. Later, the dashboard will manage cards, blurbs, lines, re-resulting, and bonus funds. The risk views, reconciliation check, Discord risk reports and card suspend switch it will sit on top of **are** in v1: see `risk.md` (ADR-023).
- Polymarket and cross-exchange prices
- NFL and other sports
- Native mobile app (v1 is a mobile-first web app)
- **Share my picks (v2/v3):** one tap to share the day's picks with friends, e.g. a shareable image or link showing the picks, lines, and prices at pick time. This needs some groundwork in v1, listed below.

- **Where to watch (later):** show each game's network on the card and link out to it. ESPN's scoreboard already provides broadcasts tagged national / home / away, e.g. "Prime Video" (national) or "MyMi / Bucks App" (away). Two pieces of work: (1) a small table mapping network names to watch URLs, and (2) logic to show the national feed first and then a local feed relevant to the user. Some games have no broadcast listed, so the card needs a fallback.
- **Cash out (later):** sell a pick back before it settles at the current price, as prediction-market platforms allow.
- **Leaderboard:** v1 ranks everyone with a won or lost pick by Return, Wins or Volume, all-time, ties sharing a rank (STO-236, STO-267; Michael, Dec 15 and Dec 20); a combined score (winnings, streaks, referrals) is still TBD (STO-27).

- **Consensus split (later):** "62% of Storyline users picked Yes" on each card. This comes from our own pick data, so it needs no new data source.
- **Streaks (later):** consecutive slate days with cards on which the user made **at least one pick**. Days without cards don't break a streak (ADR-015).
- **Community submissions (later):** users suggest storylines or markets they want to see; accepted submissions earn rewards such as pick credits (free trades).
- **Adjustable lines (later):** let users choose a different line or price on the ladder instead of only the most even one.
- **Onboarding (with login):** a short explainer of how prediction markets work.

**Configuration and flags (ADR-018):** deck size, price band, spread limit, stake, grants and intervals live in `app_config` (validated, audited). Risky features ship behind `feature_flags` (allowlist + stable % rollout). No A/B experiment framework until the audience can support it.

**Personalization (ADR-019):** a shared **core deck** for everyone; later, personalized order plus 1–2 **"for you"** cards from a wider pool. Signals: team at publish on every card, and `user_affinities` (seen vs. picked by team, player, stat, storyline type). Explicit preferences arrive with onboarding.

**Future-feature decisions (Nov 13) that shape the data model**
- **Contests + bonuses:** contests will have separate bankrolls, and Michael can grant bonuses such as a "free $20 trade". The model is **wallets** (every user has a main wallet; contests get their own) plus **pick credits**. A free trade pays **winnings only**: a $20 free trade at 40% that wins pays $30, not $50. A voided free trade comes back as a credit, not as cash.
- **Team and matchup cards** (win streaks, clinching, rivalries): cards are about a player, a team, or a game.
- **NFL is coming:** every team, player, game, and market carries a league.
- **One line per player:** one pick per card per wallet, even once lines are adjustable.
- **Friends will see each other's picks before tip-off/kickoff** once follows exist. This is an access-rule change only.
- **Cards can drop at any time of day** (e.g., injury news), so each card has its own lock time and sort order.
- **Combos/parlays:** much later. They'll be added as new tables, with no rework of existing ones.
- **No real money, ever.**

**v1 groundwork for later features**
- The ledger supports every entry type from day one, including `daily_grant`.
- The card-state model includes `live` from day one. v1 just shows it as "Locked".
- Store the full Kalshi ladder for each card's player + stat, not just the chosen line. Adjustable lines will need it.
- Every pick stores its price and timestamp at the moment it's placed. Both Share my picks and leaderboard scoring need this.
- Every pick stores its **contract count** (= $5 ÷ price). A cash-out value is contracts × the current bid, so this has to be recorded at pick time.
- Each card has a stable public ID, so a shared link can point to it later.
- Save each game's `broadcasts` from the ESPN scoreboard on the game record. We already fetch that feed, so this costs nothing.
- On first visit, capture a `?ref=` parameter, if present, as the user's referrer. This costs almost nothing now, and referral credit can't be reconstructed later. Streaks need no groundwork, since they can be calculated from pick history.

---

## 10. Open questions

None for v1.

**Resolved**
- **10 cards/day** to start. Later this becomes variable: as many as clear a quality bar.
- **No minimum-volume filter in v1.** The spread filter (≤ 5¢) is the only liquidity check. Revisit if thin markets start appearing.
- Picks are final (no cancel or edit). Cash-out comes later.
- The daily spin is claimable every day, including days with no games.
- Leaderboard scoring will be based on winnings, streaks, referrals, and other factors. It's defined later.
