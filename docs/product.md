# Why Storyline

> **The right markets, for the right fan, at the right time.**
>
> Sports prediction markets list thousands of markets every night. Storyline does two things the exchanges don't: it curates the ones that matter today, and it tells you why you should care.

## The problem
Sports prediction markets now list far more than anyone can sift through: game winners, spreads, totals, quarter and half lines, team stats, player props, futures, awards, specials. On a 9-game NBA night in November 2026, Kalshi had about 2,000 player-prop markets alone (121 players), on top of everything else across more than 4,000 sports market series. Each market has a price, and none of them says why it's interesting.

The exchanges are built for traders: grids, ladders, order books. They answer "what are the odds?" Casual fans first need someone to cut thousands of markets down to the ones worth their attention, and then to answer "why does this matter tonight?" Is it a hot streak, a player back from injury, a backup starting because the star is out, a milestone in reach? Without that, a market is just a number.

## Where this comes from
I'm an engineer turned two-time founding PM, and my career has been about bringing fans into live sports moments: spatial streaming at Magic Leap, live moments at Buzzer, daily storylines at Units, and streaming plus in-game betting with BetVision at Genius Sports. I've driven two award-winning products: BetVision (2025 AGA Online Betting Product of the Year) and Buzzer (2023 Hashtag Sports Best App or Mobile Experience).

Across all of it, I've been working on the same problem: delivering the right moment to the right fan at the right time. Storyline pulls from three of those products:

- **Buzzer: getting the right fan to the right moment.** As the first product hire and later Director of Product, I took Buzzer's app from idea to launch. Personalized alerts told fans when something worth watching was happening, like a close game in its final minutes or a player near a triple-double, and they could tap in to watch it live. With FanDuel odds integrated, fans could follow their side of a bet and get pulled in when it was on the line. Before building a prediction game, we tested demand through the activity feed, newsletter and Discord. Once built, "Pick, Watch, Win" doubled daily picks.
- **Units: curation and the "why."** I was Founding Head of Product and Design on the five-person founding team of Units, a daily fantasy startup. Units curated the day's most relevant props for casual players, each with a short TL;DR on why it mattered.
- **BetVision: the market tied to the game.** At Genius Sports I evolved BetVision into the first product to combine live streaming with in-game betting, and grew it from a single NFL product into a global, year-round platform across 5 sports and 170+ countries. Storyline's later layers, like live stat progress and where to watch, come from that side of my work.

Storyline applies the same idea to prediction markets.

### What Units taught us
- **The format works, even without a pick.** Fans opened every morning to flip through the day's storylines and read what was going on. If they made picks, great. If not, the storylines alone gave them a reason to check in every day.
- **Streaks create commitment.** Streaks ran past 100 days, and fans didn't want to lose them. Leaderboards gave them someone to beat.
- **Fans want to shape it.** We let fans submit the storylines and markets they wanted to see, and we rewarded them for it. We were building a community, not just a product.

Prediction markets now offer far more inventory than the DFS era ever did, and AI can do the daily editorial work. The format deserves another shot.

## Why now
- **Prediction markets went deep on sports.** Player props, team markets, game lines, futures: the inventory now exists on regulated exchanges, with live public prices and results. The problem has shifted from not enough markets to far too many.
- **AI can curate and write the "why" every day.** The editorial work that once needed a person (choosing what matters out of thousands of markets, then turning stats, injuries and matchups into one sentence a fan cares about) can now be generated, checked against source data, and published each morning.

## Who it's for
Casual fans who watch games, follow storylines, and would put a few dollars behind a take. Not sharps, volume traders, or people looking for an edge.

## The bet
> Curation plus the "why" beats volume. Pick the markets that matter today, explain each in a sentence or two, and casual fans will come back every morning to read the day's storylines, whether or not they make a pick. More markets don't make fans care more. Better choices and better reasons do.

## How the product builds: four layers
| Layer | Question it answers | What it looks like | Where it stands |
|---|---|---|---|
| 1. The right markets | What matters today, and why should I care? | Curation: thousands of markets narrowed to a daily set you can finish. The why: each card pairs one storyline with one market. | Live: player props, with stories about hot streaks, players back from injury and backups stepping in. Next: more story types and team markets |
| 2. The right fan | Why should *I* care? | Follow friends and see their picks, favorite teams and players, cards weighted toward what you follow, where to watch | Later |
| 3. Entertainment and gamification | Why come back tomorrow? | Play-money bankroll, daily claim, leaderboard, live stat progress during games, streaks, contests, share-my-picks | Live: bankroll, daily claim, leaderboard. Next: daily reward wheel, live stat progress. Later: streaks, contests |
| 4. Community | Why is this mine? | Fans submit storylines and markets they want to see, and are rewarded for it | Later. A Discord feed of everyone's picks is the first step |

Layer 1 is what v1 tests. If the curation and the "why" don't land, personalization and gamification won't fix it. If they do, those layers amplify it.

## Product principles
1. **Curation is the product.** What we leave out matters as much as what we show. Every card has to earn its place.
2. **The why comes first.** The storyline is the reason to care. The market is how you act on it.
3. **A prediction market, not a sportsbook.** Yes/No, prices as percentages, no "over/under," no "lock of the day."
4. **Fewer, better.** A set of stories you can finish, not a feed you scroll forever.
5. **Timely beats comprehensive.** A card about tonight's injury news beats ten generic cards.
6. **The market is the source of truth.** Prices and results come from Kalshi. We never grade our own picks.
7. **Play money, social stakes.** Friends, streaks and bragging rights are what make it matter.
8. **A community, not just a product.** Fans should help shape the day's storylines, and be rewarded for it.

## What I'm watching
Lightweight signals, not formal KPIs:
- **The morning habit:** do people open it on most game days without being reminded, and read through all of the day's storylines? Reading counts. Picks are a bonus, not the measure of success.
- **Pick rate:** of the cards they see, how many do they pick?
- **Is the curation choosing well?** Do picks spread across the day's cards, or do people skip the same kinds every day?
- **Which "whys" work?** Pick rates by story type (hot streak, back from injury, backup stepping in) show what the curation should favor, and that feeds back into the blurb style guide. New story types get measured the same way as they're added.

## Non-goals
- Real-money wagering
- Power-user tools (ladders, order books, every market)
- Covering every game or player

## Biggest risks
| Risk | How we'll know | First response |
|---|---|---|
| The AI curates poorly or its "whys" aren't compelling | Low or uneven pick rates; people stop opening | Tighten the style guide; tag story types and favor the winners |
| Kalshi lists the day's props late | No storylines by the 7 AM publish | Later retries through the morning, and keep tuning the schedule |
| Days with no games leave the app empty | Nothing to open on off days | A "What we're watching" view of upcoming storylines. NFL fills in the gaps later |
| Even-odds lines feel flat (every card pays about 2x) | Pick rate flat across cards | Add one long-shot card per day |
| ESPN's undocumented API changes | Ingest validation fails | Alerts; swap in a stats provider |

## What I'm practicing
I studied computer science at UW-Madison and started at Magic Leap as Lead Test Engineer before moving into product. Since then I've taken products from 0-to-1 at lean startups and scaled them into global platforms at a public company. In those roles I led product and was deeply involved in engineering design and technical decisions, but the hands-on building belonged to engineering teams. I've also done design and prototyping work myself.

Storyline closes that gap. I'm building a complete product end to end, hands-on, with no engineering team, directing AI agents and owning every decision and merge. The product judgment is what I bring. The engineering is what I'm practicing, and so far that's meant:
- **Back-end and data:** a worker that ingests Kalshi markets and ESPN stats under rate limits, a play-money ledger where every movement is a single database transaction, and row-level security
- **AI in production:** a curation pipeline that goes from raw data to published stories every morning, where every claim in a blurb has to cite a supplied fact
- **Shipping and running it:** a deployed web app and always-on worker, CI, alerts, and the day-to-day work of keeping it running while people use it
