# Storyline

**Every card is a story. Every story has a line.**

**Try it:** [playstoryline.app](https://www.playstoryline.app/) (best on your phone). It's designed mobile-first but built as a web app, so sharing it is just sending a link: no app store, no install.

Sports prediction markets list thousands of markets a night, and none of them tell a fan which ones matter or *why*. Storyline **curates** the ones worth caring about each day and gives each one a reason: **the right markets, for the right fan, at the right time.**

Every morning, a pipeline pulls the day's NBA player props from live [Kalshi](https://kalshi.com) prediction markets and analyzes ESPN stats, game logs and news to find the trends behind them: a hot streak, a revenge game, a backup stepping in for an injured starter. AI picks the most interesting storylines and writes a short "why care" blurb for each, grounded in those stats. It works from a playbook I wrote and keep tuning from each day's output: which story angles matter, how to rank them, and a [house voice](worker/blurb-style-guide.md) that sounds like a friend making the case in the group chat, not a stat sheet. Each becomes a card with a single Yes/No market and its live price. Fans swipe through today's storylines, make picks, and results come straight from the market.

Social trends are next: the pipeline already searches X (via Grok) for what reporters are saying, and those signals are being reviewed before they're wired into stories.

**Play money only.** Everyone starts with $100 and can claim $10 a day. Storyline is a side project built for fun: it's in early testing and isn't meant to launch publicly.

<p align="center">
  <img src="docs/images/story-card.png" width="250" alt="A story card: Nikola Jokić, 14+ rebounds, with a hot-streak story, Yes 34% / No 67% and the payout line">
  &nbsp;
  <img src="docs/images/my-picks.png" width="250" alt="My Picks: record, return and volume, with open, live and settled picks">
  &nbsp;
  <img src="docs/images/leaderboard.png" width="250" alt="Leaderboard ranked by return">
</p>

It's a rebuild of **Units**, a DFS-era startup where I was on the founding team, reimagined for prediction markets: curation and story over volume, for casual fans rather than power bettors. It starts with the NBA rather than the NFL because there are games almost every night, so there are new storylines nearly every day. NFL is on the roadmap. More in [Why Storyline](docs/product.md).

---

## How it works

```mermaid
flowchart LR
  K[Kalshi<br/>markets, prices, results] --> W
  E[ESPN<br/>stats, game logs, news] --> W
  X[X via Grok<br/>social trends, in review] -.-> W
  C[Claude<br/>curation + blurbs] <--> W
  W[Worker<br/>Node + TS on Railway, always on] -->|writes| DB[(Supabase<br/>Postgres + Realtime)]
  W -->|alerts + daily summaries| D[Discord]
  DB -->|live prices| APP[Web app<br/>Next.js on Vercel]
  APP -->|picks, claims| DB
```

- **The worker is the only thing that talks to the outside world** ([ADR-003](docs/decisions/003-worker-owns-external-calls.md)). Clients never call Kalshi, so one poll serves every user and rate limits stay a worker problem.
- **The web app reads from the database.** Realtime pushes price changes to each open card.
- **Every money movement is a Postgres function** that runs as a single transaction, behind row-level security and explicit grants ([ADR-016](docs/decisions/016-defense-in-depth-privileges.md)).

### A day in Storyline (all times ET)

| When | Job | What happens |
|---|---|---|
| 6:00 | `ingest` | Today's games, rosters and Kalshi markets, with players matched across sources |
| 6:10–6:15 | context | ESPN game logs, injuries and news. X posts from approved reporters (via Grok) are collected for review, not yet used in stories |
| 6:25 | story | Detectors find candidate storylines: streaks, milestones, revenge games, backups stepping in |
| 6:35 | curate | Claude ranks the stories, picks the line that fits each one, and writes the blurb. Every claim must cite a supplied fact |
| 6:50 | publish | Cards go live, so fans have them before 7 AM. Retries run later in the morning if Kalshi lists props late |
| All day | `price_poll` | Prices refresh about every 30s, backing off when rate-limited |
| Tip-off | | Picks lock. Prices stay live |
| After games | settle | Kalshi's result settles each card. Payouts hit the ledger exactly once |

**Why 7 AM:** early enough that fans wake up to something new, late enough that Kalshi has usually listed the day's props. Listing times vary (some days props appear mid-morning), so the schedule has later retries and will keep being tuned to avoid empty mornings.

## What's interesting here

| Problem | Approach |
|---|---|
| AI blurbs must not invent stats | The model gets numbered facts and must cite one for every claim. A validator rejects anything ungrounded, and the cited facts are stored on the card ([ADR-014](docs/decisions/014-story-chooses-the-line.md)) |
| The story should pick the market, not the other way round | Curation finds the most interesting storylines first, then picks the line on that player's ladder that fits, within a competitive price band ([ADR-024](docs/decisions/024-sources-are-pluggable-stories-come-first.md), [ADR-014](docs/decisions/014-story-chooses-the-line.md)) |
| Data sources will change | Pluggable `MarketSource`, `ContextSource` and `Curator` interfaces, with source-neutral core tables. X via Grok came later as a second context source ([ADR-021](docs/decisions/021-source-neutral-core.md)) |
| Settling twice must never pay twice | An append-only ledger in integer cents, with unique constraints that make a double payout impossible at the database level ([ADR-006](docs/decisions/006-append-only-ledger.md)) |
| A pick and a settlement racing could deadlock | One global lock order (market, then wallet). A reviewer found the deadlock, a test reproduces it, and the fix is proven by that test ([ADR-020](docs/decisions/020-lock-ordering.md)) |
| Tuning shouldn't need a deploy | Typed, range-checked settings and feature flags in Postgres, with an audit log and no defaults in code ([ADR-018](docs/decisions/018-config-and-feature-flags.md)) |

## How it's built

Storyline is built almost entirely with Claude:

- **Planning.** Every feature is scoped into a short spec with acceptance criteria and filed as a Linear ticket automatically. Work is broken into small tickets on purpose: agents do their best work on a tight scope, and each PR stays reviewable in about ten minutes. Bigger calls get two options with tradeoffs before anything is built.
- **Design.** Screens are explored in Claude Design as clickable mocks. Once I pick a direction, it's written into a [design guide](docs/design.md) the app follows.
- **Design system.** Every screen is assembled from shared components (accessible shadcn/Radix building blocks restyled with Storyline's own color, type and spacing tokens). CI fails the build on any raw color outside the tokens, and on sportsbook words like "bet" in the UI, so the app can't drift from the system ([ADR-026](docs/decisions/026-design-system-shadcn-tokens-dev-catalog.md)).
- **Building.** Claude Code agents pick up a ticket, build it, and test it. Test depth follows risk: anything touching money runs against a real database, and external APIs are tested with recorded responses.
- **Review.** Agents decide which reviewers a change needs. Every PR gets a reviewer agent, and money changes also get a QA agent that tries to break them. I merge every PR.
- **Running it.** Worker alerts and each morning's storylines post to Discord, so I can see what the pipeline did before anyone opens the app.
- **Improving the process.** The workflow gets tuned as it goes, whenever reviews start dragging or token use gets heavy. When PRs started taking an hour, local test runs were cut to the fast suites and the slower ones moved to CI. When review got expensive, review agents were trimmed so each change gets only the reviewers its risk calls for.

The big calls are written up as [decision records](docs/decisions/), including the ones that changed along the way.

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

- **Shipped:** daily AI-curated storylines, Yes/No picks with live prices, settlement from Kalshi results, My Picks, daily $10 claim, leaderboard, Discord alerts and pick feed
- **Next:** more story types (milestones, matchups, breakouts), team markets (spread, moneyline, total), a "What we're watching" view for days with no games, live stat progress on cards
- **Later:** sign-in, follows and sharing, contests, an admin dashboard over the existing risk views, NFL
