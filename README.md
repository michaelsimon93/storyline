# Storyline

**Every card is a story. Every story has a line.**

**Try it:** [playstoryline.app](https://www.playstoryline.app/) (best on your phone). It's designed for mobile, but I started with a web app so it's easy to share.

Storyline is a daily, AI-curated lineup of sports prediction markets. It cuts thousands of markets down to the ones worth caring about and tells fans why each one matters: a hot streak, a player back from injury, a backup stepping in for an injured starter. **The right markets, for the right fan, at the right time.**

Every morning, a pipeline pulls the day's NBA player props from live Kalshi prediction markets and analyzes ESPN stats, game logs and news to find the trends behind them. AI picks the most interesting storylines and writes a short "why care" blurb for each, grounded in those stats. It works from a playbook I wrote and keep tuning from each day's output: which story angles matter, how to rank them, and a [house voice](worker/blurb-style-guide.md) that sounds like a friend making the case in the group chat, not a stat sheet. Each becomes a card with a single Yes/No market and its live price. Fans swipe through today's storylines, make picks, and results come straight from the market.

Social trends are next: the pipeline already searches X (via Grok) for what reporters are saying, and those signals are being reviewed before they're wired into stories.

**Play money only.** Everyone starts with $100 and spins a daily reward wheel for $5 to $100. Storyline is a side project built for fun: it's in early testing and isn't meant to launch publicly.

<p align="center">
  <img src="docs/images/story-card.png" width="250" alt="A story card: Cooper Flagg, 10+ assists, with a hot-streak story, Yes 31% / No 70% and the payout line">
  &nbsp;
  <img src="docs/images/my-picks.png" width="250" alt="My Picks: record, return and volume, with open, live and settled picks">
  &nbsp;
  <img src="docs/images/leaderboard.png" width="250" alt="Leaderboard ranked by return">
</p>

It's a rebuild of **Units**, a DFS-era startup where I was on the founding team, reimagined for prediction markets: curation and story over volume, for casual fans rather than power bettors. It starts with the NBA rather than the NFL because there are games almost every night, so there are new storylines nearly every day. NFL is on the roadmap.

---

## How it works

<!-- Source: docs/images/architecture.mmd. Regenerate both PNGs with @mermaid-js/mermaid-cli (-t dark / -t default, -b transparent, -s 2). An image, because GitHub's mobile view shows Mermaid as raw code. -->
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/architecture-dark.png">
    <img src="docs/images/architecture-light.png" width="560" alt="Architecture: Kalshi, ESPN and X feed the worker, which also calls Claude. The worker reads and writes Supabase and posts alerts, summaries and the pick feed to Discord. Supabase sends cards and live prices to the web app, which sends picks and claims back.">
  </picture>
</p>

- **The worker is the only thing that talks to the outside world.** Clients never call Kalshi, so one poll serves every user and rate limits stay a worker problem. That includes Discord: picks are saved by the app, and the worker reads new ones from the database and posts them to the pick feed.
- **The web app reads from the database.** Realtime pushes price changes to each open card.
- **Every money movement is a Postgres function** that runs as a single transaction, behind row-level security and explicit grants.
- **No data source is baked in.** Kalshi, ESPN and X each plug in through a small adapter that translates their data into Storyline's own format, so any of them can be swapped out or joined by another (a second exchange, a different stats feed) without reworking the app. X (via Grok) was added this way after the other two.

This setup is built for where Storyline is today: one always-on worker running jobs on a schedule, and Postgres for most things, with no queue or extra services. It's the right setup for a solo project, not a long-term scale plan. As it grows, I'd move jobs onto a durable queue with separate workers per job type, and start the morning pipeline when Kalshi lists the day's props instead of at a fixed time.

### A day in Storyline (all times ET)

| When | Job | What happens |
|---|---|---|
| 6:00 | `ingest` | Today's games, rosters and Kalshi markets, with players matched across sources |
| 6:10–6:15 | context | ESPN game logs, injuries and news. X posts from approved reporters (via Grok) are collected for review, not yet used in stories |
| 6:25 | story | Detectors find candidate storylines: hot streaks, players back from injury, backups stepping in |
| 6:35 | curate | Claude ranks the stories, picks the line that fits each one, and writes the blurb. Every claim must cite a supplied fact |
| 6:50 | publish | Cards go live, so fans have them before 7 AM. If Kalshi lists props late, the chain retries every hour until 6 PM |
| All day | `price_poll` | Prices refresh about every 30s, backing off when rate-limited |
| Tip-off | | Picks lock. Prices stay live |
| During games | `game_status` | Every 2 minutes, ESPN's scoreboard moves cards to Live, then Final |
| During games | `live_stats` | Every minute, ESPN box scores update each live card's score, quarter and stat line |
| During and after games | settle | Every minute, Kalshi's results settle picks (a Yes can win mid-game). Payouts hit the ledger exactly once |

**Why 7 AM:** early enough that fans wake up to something new, late enough that Kalshi has usually listed the day's props. Listing times vary (some days props appear mid-morning), so the pipeline retries every hour until evening and stays quiet until props appear.

## What's interesting here

| Problem | Approach |
|---|---|
| AI blurbs must not invent stats | The model gets numbered facts and must cite one for every claim. A validator rejects anything ungrounded, and the cited facts are stored on the card |
| The story should pick the market, not the other way round | Curation finds the most interesting storylines first, then picks the line on that player's ladder that fits, within a competitive price band |
| Settling twice must never pay twice | An append-only ledger in integer cents, with unique constraints that make a double payout impossible at the database level |
| A pick and a settlement racing could deadlock | One global lock order (market, then wallet). A reviewer found the deadlock, a test reproduces it, and the fix is proven by that test |
| Tuning shouldn't need a deploy | Typed, range-checked settings and feature flags in Postgres, with an audit log and no defaults in code |

## How it's built

Storyline is built almost entirely with Claude:

- **Planning.** Every feature is scoped into a short spec with acceptance criteria and filed as a Linear ticket automatically. Work is broken into small tickets on purpose: agents do their best work on a tight scope, and each PR stays reviewable in about ten minutes. Bigger calls get two options with tradeoffs before anything is built, and the ones that would be hard to undo get a short decision record.
- **Design.** Screens are explored in Claude Design as clickable mocks. Once I pick a direction, it's written into a [design guide](docs/design.md) the app follows.
- **Design system.** Every screen is assembled from shared components (accessible shadcn/Radix building blocks restyled with Storyline's own color, type and spacing tokens). CI fails the build on any raw color outside the tokens, and on sportsbook words like "bet" in the UI, so the app can't drift from the system.
- **Building.** Claude Code agents pick up a ticket, build it, and test it. Test depth follows risk: anything touching money runs against a real database, and external APIs are tested with recorded responses.
- **Review.** Agents decide which reviewers a change needs. Every PR gets a reviewer agent, and money changes also get a QA agent that tries to break them. I merge every PR.
- **Running it.** Worker alerts and each morning's storylines post to Discord, so I can see what the pipeline did before anyone opens the app.
- **Improving the process.** The workflow gets tuned as it goes, whenever reviews start dragging or token use gets heavy. When PRs started taking an hour, local test runs were cut to the fast suites and the slower ones moved to CI. When review got expensive, review agents were trimmed so each change gets only the reviewers its risk calls for.

## Repo guide

| Path | What's there |
|---|---|
| [`web/`](web/) | Next.js app: Stories, Picks and Leaders tabs, deployed on Vercel |
| [`worker/`](worker/) | Always-on TypeScript worker on Railway: ingest, context, curation, publishing, price polling, settlement, alerts |
| [`supabase/migrations/`](supabase/migrations/) | Schema, RLS policies and money functions (`place_pick`, `settle_market`, `claim_daily`, …) |
| [`supabase/tests/`](supabase/tests/) | SQL scenario tests, run in CI against Postgres 17 |
| [`docs/product.md`](docs/product.md) | Why Storyline exists: the problem, the bet, principles, risks |
| [`docs/spec.md`](docs/spec.md) | Product spec: scope, card states, bankroll, resulting, acceptance criteria |
| [`docs/design.md`](docs/design.md) | UI source of truth: tokens, components, motion rules |
| [`docs/risk.md`](docs/risk.md) | Running the book: exposure, reconciliation, promo spend |
| [`docs/decisions/`](docs/decisions/) | Architecture decision records |
| [`docs/runbook-deploy.md`](docs/runbook-deploy.md) | Deploying the database and worker: setup, migrations, health checks, rollback |
| [`.claude/`](.claude/) | Review agents and the `/ship` and `/retro` commands |

## Running it locally

Needs Node 22 and Postgres 17 (CI's versions).

```bash
cp .env.example .env    # fill in Supabase keys. Webhook and X keys are optional: unset turns those features off

# Database: apply migrations and run the scenario tests
PGHOST=localhost PGUSER=postgres ./supabase/tests/run.sh

# Worker
cd worker && npm install
npm test                                   # unit tests
npm run job -- ingest                      # run one job (uses DATABASE_URL)
npm start                                  # run the scheduler

# Web app (needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY)
cd web && npm install && npm run dev
```

## Roadmap

- **Shipped:** daily AI-curated storylines, Yes/No picks with live prices, settlement from Kalshi results, display names and profiles, My Picks (with a tap-through sheet per pick), live stats on cards during games (score, quarter and a meter toward the line, on a stats side the card flips to), a daily reward wheel ($5 to $100, weighted odds picked by the server), leaderboard, Discord alerts and pick feed
- **Next:** more story types (revenge games, milestones, matchups, breakouts), team markets (spread, moneyline, total), a "What we're watching" view for days with no games, live progress rings on My Picks
- **Later:** sign-in, follows and sharing, contests, an admin dashboard over the existing risk views, NFL
