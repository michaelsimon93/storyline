# Storyline design rules

The single source of truth for Storyline's UI. Build sessions and reviewers check PRs against this file. If a screen needs something this file doesn't allow, change this file in the same PR (or open a `needs-decision` issue). Don't add a one-off style.

Visual reference: the "Storyline v1 designs" canvas (private, linked from STO-45). Where the canvas and this file disagree, this file wins.

---

## Brand

From the STO-58 brand review (canvas above). Rationale for card style and imagery: [ADR-025](decisions/025-card-style-and-player-imagery.md).

- **Feels like:** clean, modern, smooth, dark. A trading card you'd want to flip through, in a modern app.
- **Who it's for:** NBA fans who'd rather talk through a game with friends than study odds. They open it daily to flip through the day's storylines, with or without making a pick.
- **Must not look like** a sportsbook or DFS app (no odds ladders, no "lock it in", no real-money cues), or a stock-trading app. It feels like a prediction market: YES/NO, % prices, a payout line.
- **Principles:** story first, line second. Fewer, better (a set you can finish). The market is the source of truth. A community, not just a product.
- **Voice:** a group chat with betting buddies, or a friend at the bar. Casual but informative, a little shit-talking, hype for players. Not AI-sounding. Copy rules are in §5.
- **Surfaces:** foil for cards (style A, "modern foil"), glass for sheets (half sheet, profile sheet), liquid glass for the tab bar (STO-230).

---

## 1. Structure

- **Three layers.**
  - **Tokens:** `web/app/tokens.css` (CSS variables, exposed to Tailwind v4 via `@theme inline`). See [ADR-026](decisions/026-design-system-shadcn-tokens-dev-catalog.md).
  - **Building blocks:** shadcn, restyled, in `web/components/ui`.
  - **Storyline components:** `web/components/storyline`.
- **Screens only put components together.** No colors, sizes or one-off styles in screen files. A missing look means a missing variant on a component.
- **Components take data through props only.** Fetching data happens in screens.
- **Every variant appears on `/dev/components`**, built from sample data.
- **"Why" comments:** a component with non-obvious behavior starts with a short `// Why:` comment that cites its issue or ADR.

## 2. Tokens

**No raw color codes outside the tokens file.** CI enforces it: `npm run check:colors` in `web/` (allowlist in `web/scripts/check-raw-colors.mjs`). Use tokens by meaning, never by hue: a "win" is `--win` even where another green would look the same. Dark theme only.

### Color

| Token | Value | Use |
|---|---|---|
| `--bg` | #07080B | App background |
| `--surface` | #10121A | Card body, sheets, lists |
| `--surface-2` | #151821 | Chips, tiles, secondary buttons, disabled pick buttons |
| `--surface-raised` | #2A2F3D | Selected segment or tab |
| `--border` | #262A36 | Outlines |
| `--border-subtle` | #1F2330 | Row dividers, tile borders |
| `--text` | #F4F5F7 | Primary text |
| `--text-2` | #D7DAE1 | Card blurb |
| `--text-3` | #B4B9C4 | Supporting copy |
| `--text-muted` | #9AA0AE | Labels, metadata, payout line |
| `--text-disabled` | #8A90A0 | Text on disabled buttons |
| `--yes` / `--yes-soft` / `--yes-border` / `--yes-text` | #2F7BF6 / #1B2232 / #2F3A52 / #8DB6FF | YES: selected fill, resting fill, outline, YES-colored text |
| `--no` / `--no-soft` / `--no-border` / `--no-text` | #C9541F / #2A1E1C / #4A3530 / #F2A27E | NO, same pattern |
| `--reward` / `--reward-light` / `--reward-ink` / `--reward-soft` | #F5B82E / #FFD873 / #1A1406 / #1F1A0A | The daily claim, the end card, the brand book, the split between YES and NO |
| `--reward-border` | #5C4E22 | Claim modal, Wrap up chip |
| `--shadow-reward-glow` / `--shadow-reward-glow-peak` | gold ring + halo, dim / bright | The balance pill while the daily claim is ready (STO-22) |
| `--reward-glow` / `--reward-shade` / `--shadow-reward-coin` | #3A2F0E / #B9831A / gold halo | The claim modal's top light (STO-22); the shade and coin halo are unused since the spin wheel replaced the coin (STO-248) |
| `--reward-deep` | #3A3320 | End card foil (gradient ends) and icon-tile edge, Wrap up chip |
| `--divider-idle` | #3A3F4D | The YES/NO divider when idle; the live meter's zone past the line when there's no pick (v1.1) |
| `--medal-silver` / `--medal-bronze` / `--medal-ink` | #D3D6DD / #C98A5A / #07080B | Leaderboard podium: the #2 and #3 avatar rings and rank badges, and the badge numeral (STO-236). #1 uses `--reward` |
| `--holiday` / `--holiday-soft` / `--holiday-deep` / `--holiday-border` / `--holiday-tile` / `--holiday-glow` / `--snow` | #6FCF97 / #16301F / #0E1A13 / #24432F / radial soft → deep / faint gold drop-shadow / white at 22% | The Christmas Eve Stories empty state only (STO-246): the tree, its tile, the glow around it and the still snow. Never on any other screen |
| `--shadow-podium-gold` | gold halo | The #1 podium avatar (STO-236) |
| `--glass-bg` / `--glass-border` / `--glass-blur` | rgba(21,24,33,.72) / rgba(255,255,255,.10) / 20px | Glass surfaces: half sheet, profile sheet |
| `--liquid-bg` / `--liquid-blur` / `--liquid-saturate` | rgba(21,24,33,.30) / 10px / 200% | Liquid glass: the tab bar (STO-230) |
| `--liquid-rim` / `--liquid-shine` | white gradient rim, .55 top-left to .04 mid to .30 bottom-right / inset top highlight | The tab bar's light-catching edge |
| `--liquid-lens` / `--liquid-lens-shine` | rgba(255,255,255,.15) / inset top highlight | The current tab's lens |
| `--scrim` | rgba(4,5,8,.72) (.62 for a sheet over the list) | Behind modals and sheets |
| `--sheen` | linear-gradient(115deg, transparent 32%, rgba(255,255,255,.10) 46%, rgba(255,255,255,.03) 54%, transparent 68%) | Overlay on every card. Shifts with device tilt in the app |
| `--win` | #7BD88F | Won; the live meter's zone past the line on a YES pick (v1.1, §3 Live stats side) |
| `--loss` | #FF8A8A | Lost; the live meter's zone past the line on a NO pick (v1.1) |
| `--void` | #C9CDD6 | Void, ruled out, result pending |
| `--error` | #FF8A8A | Form errors |
| `--live` | #FF5C5C | The Live dot on the line row, always beside the word "Live" (STO-197) |
| `--halo-win` / `--halo-loss` | `--win` / `--loss` radial glow + faint wash | The pick sheet's halo behind the card on a won or lost pick (STO-251). One gradient each, so on-device tuning is a one-line change (Michael, Dec 18: start soft for both) |

- **Team colors** (card foil, number disc, name band) come from card data, not tokens. They're the only colors allowed outside the tokens file, and only inside `StoryCard`, list rows and `PickRow` cells (the glow and the headshot disc, STO-213). In v1.1 that includes the live scoreboard's two-team glow (both teams' primaries, the opponent's too) and the live meter's fill (§3 Live stats side).
  - They are `teams.primary_color` and `teams.secondary_color` (#RRGGBB), written by ingest from the static 30-team table in `worker/src/domain/nbaTeams.ts`. ESPN is not a color source in v1.
  - **Text on a team color** comes from `textOnTeamColor(teamHex, lightInk, darkInk)` in `web/lib/team-contrast.ts`. The rule: use whichever of the light (`--text`) or dark (`--bg`) ink contrasts more with the team color. If neither reaches 5.6:1 (`TEAM_TEXT_TARGET`: the margin that keeps every team at 4.5:1 or better under the peak `--sheen`, STO-151; about 10 of the 60 colors), darken the team color in 4% steps until one does. Light colors never darken: the Lakers' gold (#FDB927) and the Jazz's yellow take dark text. The function returns the color to paint, the `tone` (`light` = `--text`, `dark` = `--bg`) and the ratio. Apply it to both primary and secondary wherever text sits on them, initials on the number disc included. It checks the flat team color under the text; the 5.6:1 margin covers the `--sheen`, and `web/test/StoryCard.test.tsx` measures the name band, number disc and initials disc with the sheen at full over the real 30-team table.
  - Tests check Lakers gold, Jazz yellow, Spurs silver, dark teams and a 216-color grid.
- **Gold (`--reward`) is reserved** for the claim (the modal, the glowing balance pill, the Out of funds button), the end card, the Wrap up chip, the brand book (STO-195) and the app icon built from it, the hook icon on cards, the Leaders trophy (coming soon and the empty board, STO-193), the #1 ring, halo and rank badge on the leaderboard podium (STO-236; Michael picked the B2 podium, Dec 15), the YES/NO divider (`--divider-idle` when idle), the current tab's icon in the tab bar and the star on the Christmas Eve tree (STO-246). Never use it for a regular CTA.
- **App icon** (favicon, home-screen icon, the icon iMessage and other apps show beside a shared link): the brand's gold open book on `--bg`, never the bolt, which stays the cards' hook icon (STO-229). `web/scripts/build-icons.mjs` writes every icon file from the book and the tokens; re-run it rather than editing a PNG.
- **Picked emphasis uses `--yes-text` and `--no-text`.** No one-off blues or oranges (the canvas used #5E8CFF and #E0763A before the review).
- **Regular primary buttons use `--yes`** (blue) with white text.

### Type

| Role | Family | Weight | Sizes (px) |
|---|---|---|---|
| Card display: player name, line, card number, stat tiles, price numerals (24/800), YES/NO label (15) | Barlow Condensed | 700–800 | 44, 36, 34, 30, 28, 24, 22, 20, 17, 15 |
| Titles: screen titles, empty-state and modal headings | Inter | 800, sentence case, -0.02em | 26 (modal and empty-state headings 26–28; the welcome hero 34, -0.03em) |
| CTAs, including "Spin" | Inter | 700 | 14–17 |
| Buttons on a filled `--yes` or `--no` (primary buttons, picked YES/NO) | Inter | 700 | 19 (large text: `--text` is 3.64:1 on `--yes`, 4.03:1 on `--no`) |
| Body: blurbs, metadata, labels, inputs | Inter | 400–700 | 17 (inputs), 15, 14, 13, 12, 11 |

- Barlow stays on cards for identity. Everything else that was Barlow is now Inter.
- Barlow display text is uppercase, except numbers and prices. Inter titles are sentence case.
- Labels (11–12px Inter 600–700) are uppercase with 0.08–0.12em letter spacing.
- Nothing is smaller than 11px.

### Spacing

- A 4px scale: 4, 8, 12, 16, 20, 24, 32, 48.
- Screen padding is 24px horizontally.
- The default gap between stacked elements is 12px. Tight groups (chips, dots) use 8px or 4px.

### Radius

| Token | Value | Use |
|---|---|---|
| `--radius-pill` | 999px | Chips, badges, tab bar, primary buttons |
| `--radius-card` | 22px (16px inner) | Story card, end card |
| `--radius-sheet` | 28px | Modal, bottom sheet (top corners) |
| `--radius-tile` | 16px | Stat tiles, lists, toasts |
| `--radius-control` | 14px | Inputs, pick buttons (outer corners; 6px where YES and NO meet) |

### Shadow

| Token | Value |
|---|---|
| `--shadow-card` | `0 18px 40px rgba(0,0,0,.55)` |
| `--shadow-modal` | `0 24px 60px rgba(0,0,0,.6)` |
| `--shadow-pill` | `0 8px 24px rgba(0,0,0,.45)` (the floating tab bar) |

### Glass

Glass surfaces (half sheet, profile sheet) use `--glass-bg`, `--glass-border` and a `--glass-blur` backdrop blur, with `--scrim` behind sheets.

**Liquid glass** (Michael, Dec 10, STO-230: "more like Apple's liquid glass") is the tab bar only. A thin tint (`--liquid-bg`) over a short, saturated blur lets what scrolls under the bar show through as color, not shapes. A 1px gradient rim (`--liquid-rim`) catches light on the top-left and bottom-right, with a soft inner highlight on top (`--liquid-shine`). The current tab sits in a clear lens (`--liquid-lens`). Sheets keep the heavier glass: they hold text to read, so they need the darker tint. Under `prefers-reduced-transparency` the bar's fill is solid `--surface` with no blur; the rim and inner highlight stay, since they're edges, not see-through (Safari doesn't report that setting yet; Chrome does). Real refraction (bending what's underneath) is left out: it needs an SVG backdrop filter that Safari doesn't support.

### Motion

| Token | Value | Use |
|---|---|---|
| `--motion-fast` | 150ms | Button press, fades |
| `--motion-base` | 200ms | Card swipe, scaling the peeking cards, state changes |
| `--motion-sheet` | 250ms | Modal and sheet open and close; the tab bar lens sliding to the new tab (with `--ease-lens`, a slight overshoot) |
| `--ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | All of the above |
| `--ease-lens` | `cubic-bezier(0.3, 1.35, 0.5, 1)` | The tab bar lens: settles with a slight overshoot (STO-230) |
| `--motion-pulse` | 2400ms | One breath of the claim pill's glow |
| `--motion-roll` | 1100ms | One reel of the balance roll after the daily claim (STO-224; slowed from 700ms so it reads, STO-232) |
| `--motion-roll-stagger` | 160ms | Extra time for each reel to the right, so they stop left to right |
| `--motion-roll-hold` | 500ms | The pill stays gold this long after the last reel lands |
| `--ease-roll` | `cubic-bezier(0.15, 0.6, 0.2, 1)` | The reels: a fast spin that slows into the landing |
| `--motion-spin` / `--motion-spin-hold` | 5000ms / 400ms | The daily spin wheel's turn, then a beat on the landed slice before the result copy (STO-248) |
| `--ease-spin` | `cubic-bezier(0.12, 0.72, 0.16, 1.015)` | The wheel: fast, slowing into the landing with a hair of overshoot |
| `--motion-flip` | 450ms | The card flip between the story and stats sides (v1.1; Michael, Dec 18, picked over 250ms, which felt rushed for a 180° turn). Same speed both ways |
| `--toast-duration` | 2600ms | Toasts (failed pick, failed collect) |

- Under `prefers-reduced-motion`, transitions become opacity only: no slide, scale or shimmer.
- **Card flip** (v1.1, §3 Live stats side): the card turns on its vertical axis over `--motion-flip` with `--ease-standard`, the same both ways. Under reduced motion the two sides crossfade.
- **Live numbers** (score, quarter, stats, the meter's knob) update in place, like prices (§4): no count-up, slide, flash or announcement on each poll.
- Nothing loops or pulses except the Live dot (v1.1) and the balance pill's gold glow while the daily claim is ready (Michael, Dec 9): it breathes between `--shadow-reward-glow` and `--shadow-reward-glow-peak` over `--motion-pulse` (2.4s), changing only the shadow so nothing moves. Under `prefers-reduced-motion` it holds still at `--shadow-reward-glow`.
- The daily spin wheel turns once, about five turns over `--motion-spin`, and stops on a slice showing the amount the server paid (STO-248). It plays once per claim, so it isn't a loop. Under `prefers-reduced-motion` it doesn't turn: the landed slice and the result just appear.
- After the daily claim is collected, the balance rolls up once like a slot machine (Michael, Dec 10, STO-224): only the digits that change spin, each making one full turn and landing on its new value, reels stopping left to right. It plays once and lands in about 1.1–1.5s (a tad slower than the first cut so people notice it, Michael Dec 11, STO-232), so it isn't a loop. Under `prefers-reduced-motion` the new amount just appears.

## 3. Story card

### Anatomy (top to bottom)

1. **Foil frame:** 7px of team-color gradient, `--radius-card`, `--shadow-card`. Style A, "modern foil" (ADR-025). The `--sheen` overlay covers the whole card.
2. **Art area (184px):** the background is a team-color glow, `radial-gradient(circle at 50% 40%, <primary> 0%, --surface 78%)`, so the light sits behind the disc and fades to the card surface at the edges (the canvas; STO-209). `<primary>` is the name band's color, so the glow and band match.
   - Top row: the status badge on the right; nothing on the left. The Locked badge is a lock icon with no visible word; "Locked" stays as screen-reader text. Before tip-off (Open, Picked, Price delayed, Out of funds) there is no badge: the time is already in the line row (STO-174). Live and Final have no badge either: they take the time's place in the line row (STO-197).
   - Center: the player's ESPN headshot, inside a 112px ring disc (team secondary fill, a 4px ring in the name band's ink; Michael, Dec 7). The fallback is the same disc with the player's number in team colors, used when the URL is missing or the image fails to load. If the player has no number either (ESPN omits it for some new signings), the disc shows the player's initials. The headshot `<img>` uses `alt=""`, since the name band carries the name. No team logos on the story side (the live scoreboard has them, §3 Live stats side). *Initials fallback decided in STO-152 (option A).*
   - Hook tag: the hook (icon plus hook name) is a pill centered on the disc's bottom edge, overlapping it, in `--bg` with a `--border` edge. The icon is a flame for Hot streak and the bolt for every other hook (STO-190). (Michael, Dec 8, STO-198: it frees the corner so the headshot can grow, and nothing below the name band moves.) The disc and tag are centered as one group in the art above the name band, with equal gaps above and below (Michael, Dec 8). The top-right badge floats over the art. Locked and Ruled out are icon-only badges so they clear the ring (Ruled out: Michael, Dec 8, STO-204, over "Out" or a smaller disc); Paused and Void keep their words and already clear it.
   - Bottom: the name band, with the player name (uppercase) on the left and `TEAM · POS` on the right.
3. **Line row:** the stat and line ("25+ PTS") on the left; opponent and time on the right: "vs BOS · 7:30 PM ET" at home, "at BOS · 7:30 PM ET" on the road. Once ESPN says the game is on, the time becomes "● Live" (dot in `--live`, word in bold `--text`); once the game is over, "Final" in bold `--text`: "vs BOS · ● Live", "vs BOS · Final" (Michael, STO-197). In v1.1 the stats side replaces the line row while the game is on (Live stats side, below).
4. **Stat row:** retired. Live and Final stats live on the stats side (Live stats side, below); there is no "Finished with 31 PTS · needed 25" row on the story side.
5. **Blurb:** `--text-2`, 14px, about 3 lines at most. The style guide limits blurb length; the card never scrolls.
6. **Pick buttons:** YES on the left and NO on the right. Each button's width is proportional to its price, but never narrower than its own content (price and label), so a lopsided price can't clip it (STO-185). A 4px divider sits between them (`--reward`, or `--divider-idle` when idle). 50px tall. Price first: see §4.
7. **Footer line:** the payout line, the user's pick, or the status message (§4, §5). One line, centered, 11.5–12px.

**Size:** 300px wide. The height follows the screen (STO-223, Dec 10: Safari's floating toolbar leaves a taller page than Chrome iOS, and a fixed card put all of it between the ticker and the tab bar). On a short screen the card is 488px with 32px ticker chips, 10px above them and 12px below. Extra height is shared out (Michael, Dec 10: so the card doesn't fill with dead space): a quarter grows the ticker chips (up to 40 × 125px), an eighth each widens the gaps above and below them (up to 16 and 20px), and the card takes the rest, up to 520px. Nothing inside the card scales: its extra height goes into the spacer above the pick buttons, which is why the card is capped. The 12–20px chips-to-tab-bar gap holds up to about 750px of viewport height; past the card's cap, the leftover is split above the card and below the ticker so the stack stays centered. The end card and the loading card match the story card. Fitting short phones and a flexible width are still STO-186. Previous and next cards peek about 30px from each side, at 0.94 scale and 0.45 opacity. Peeking cards are inert and hidden from screen readers.

### Player imagery

- **Headshots come from ESPN.** The default is to store the ESPN URL on the player row. Mirroring images into Supabase Storage is the upgrade path. *Michael hasn't confirmed this choice, and the URL pattern and jersey-number source are unverified: check both in the worker (STO-148).*
- **Every card works without an image.** The number-circle fallback is a first-class state, not an error state.
- **Team logos only on the live scoreboard** (Michael, STO-262). Nowhere else on the card in v1.
- **The flip is reserved for style B** (story on one side, stats on the other, v1.1), so don't use it for tap-to-expand. It's a button, not a gesture: horizontal swipes belong to the carousel.

### States

`StoryCard` takes one `state` prop covering all 14 rows below (STO-43; Live renders as a v1.1 preview). No state exists outside this table.

| State | When | Status badge | Pick buttons | Footer |
|---|---|---|---|---|
| **Loading** | Cards haven't loaded yet | — | — | — |
| **Open** | Published, before tip-off, no pick yet | — | Enabled, `*-soft` fills | Payout line |
| **Picked** | Open, and the user has picked | — | Chosen side filled (no ✓: the fill marks the pick, Dec 8); other side disabled (`--surface-2`, `--text-disabled`) | "$5 pays $8.62 if it hits" in `--yes-text` or `--no-text`, matching the chosen side |
| **Price delayed** | Open, and the price is older than `max_price_age_seconds` (15 minutes) | — | Both disabled; the last price stays on the buttons ("—" only if the card never had a price) | "Last updated 2:45 PM ET" in muted text. If the card never had a price: "—" on the buttons and "Waiting for a price". If the time is unknown (a pick was just refused for an old price): "Price may be out of date". Under 15 minutes a card just reads Open: no message (STO-177) |
| **Out of funds** | Open, and the balance is under $5 | — | Both disabled | Claim available: "Spin to keep playing" (a `--reward` button replaces the pick buttons and opens the spin). Already claimed: "You have $X. Your next spin unlocks tomorrow." |
| **Ruled out** | ESPN lists the player Out, before tip-off | Ruled-out icon (circle with a slash; "Ruled out" for screen readers) | Both disabled; card in grayscale | User picked: "Ruled out · $5 back when the game settles". No pick: "Ruled out". |
| **Paused** | The market isn't trading (not an ESPN Out), before tip-off | "Paused" | Both disabled | "Picks paused until trading resumes" |
| **Locked** | After tip-off, until ESPN reports the game in progress (or for a canceled game) | Lock icon (read as "Locked") | Both disabled; the user's pick keeps its fill | User picked: "Your YES at 58% · now 71%". No pick: "Picks closed at tip-off". |
| **Final, result pending** | ESPN says the game is final, and the market has no result yet | — (line row: "Final") | As in Locked, without prices (after the game Kalshi's asks read 100% on both sides) | "Result pending" |
| **Won** | Settled, and the pick won | — (line row: "Final") | As in Locked, without prices | "WON · $8.62" (no "paid", Michael Dec 7) in `--win`, 16px |
| **Lost** | Settled, and the pick lost | — (line row: "Final") | As in Locked, without prices | "LOST · $5.00" in `--loss`, 16px |
| **Void** | Settled void (Kalshi `scalar`) | "Void", or the Ruled-out icon if ESPN listed him Out before tip-off | Disabled; card in grayscale | "Didn't play · $5.00 refunded" or "Ruled out · refunded" |
| **Final, no pick** | Settled, and the user didn't pick | — (line row: "Final") | Disabled, without prices | "Final · YES hit. You didn't pick this one." (or NO), in `--void` |
| **Live** | ESPN says the game is in progress | — (line row: "● Live", "● Live · Q3" once we have the period) | As in Locked | As in Locked. In v1.1 the card opens on the stats side once stats exist (Live stats side, below); this row is its story side |

- **Loading:** a card-shaped skeleton (same frame and size) in `--surface` and `--surface-2` blocks. No spinner. Static under reduced motion.
- **Grayscale** applies only to Ruled out and Void.
- **Status beats balance:** a card that is Locked, Final or Out shows that state even if the balance is under $5.

### Live stats side (v1.1, STO-23)

Mocks: project files `live-stats/live-f-states.png`, `live-f-{320,402}.png`, `final-card-states.png`. Michael's model (Dec 18): one side story, the other stats, always. During a game the card opens on the stats side; the flip button shows the story side, which is the Live row above.

- **Kept from the story side:** the foil, the art area (headshot, hook tag, name band). Everything below the name band is one tile.
- **The tile** (`--surface-2`, `--radius-tile`, fills the space between the name band and the footer, so nothing floats):
  - **Scoreboard** on top, on a two-team glow: a 100deg gradient from the away primary (0–25%) to the home primary (75–100%), each end through `teamGlow()`. Away logo and score on the left, home score and logo on the right, the "away @ home" order US scoreboards use (Michael, STO-263; scores Barlow, 800; logos 36px, ESPN's CDN via `teamLogoUrl()`, falling back to the abbreviation if the image fails; Michael, STO-262). The center holds the period ("Q3", "HALF", "END Q3", "OT", "2OT"), with the clock under it while live, the pair vertically centered with the scores; or "FINAL" once the game is over. No "● LIVE" label here (Michael, STO-262): the period already says the game is on. While a period is being played, the game clock sits under the period ("Q3" over "6:20"; Inter 12px, 600, tabular numbers, `--text-muted`): ESPN's clock as of the last poll, every 15s (Michael, STO-264/STO-266). It steps; it never ticks on its own. No clock at breaks or on Final. During a game both scores are `--text`: a lead isn't highlighted (Michael). On Final the loser's score is `--text-muted`.
  - A `--border-subtle` divider, then the **progress row**: "18 OF 25 PTS" on the left (the stat label as on the line row); on the right "7 to go" (YES pick or no pick) or "2 to spare" (NO pick; spare = line − value − 1), in `--text-muted`. Once the line is reached the right side is empty: no "Cleared" (it truncated, Michael).
  - **Meter:** a track (`--surface-raised`) with the line marked at 72% of its width. The zone past the line is `--win` on a YES pick, `--loss` on a NO pick, `--divider-idle` with no pick. The fill and knob run from the left to the value. Once the value reaches the line the knob snaps to the end of the track, not placed by how far over (Michael). Values past the line never overflow.
  - **Fill color** (Michael, Dec 18): the player's team primary, unless it is under 2:1 on the track or it clashes with the pick's zone (a green-hued primary on a YES pick, a red-hued one on a NO pick); then the secondary, under the same test; else `--text-3`. With no pick, the primary (the zone is neutral). Example: Nuggets navy fails on the track, so their gold fills.
  - **Box strip:** four stat cells (value in Barlow 800, label 11px uppercase `--text-muted`: the 11px floor, §2) chosen per card stat in spec §4 (always MIN; PTS on any non-points line).
- **Footer:** as the Live and result rows of the States table: "Your YES at 58% · now 71%" or "Picks closed at tip-off" while live; "WON · $8.62", "LOST · $5.00", "Result pending", "Final · YES hit. You didn't pick this one." once over. The market line row is not on this side (Michael): the progress row carries the line.
- **Flip button:** 44px, bottom-right over the footer, a turn-around icon, `--text-muted` on `--surface-2`. Label "Show story" on the stats side, "Show stats" on the story side. Hidden before tip-off until the pre-game stats side (e.g. last 5 games) is designed, and hidden while a Live card has no stats yet.
- **Final:** the meter, progress row and box strip freeze at ESPN's final numbers; the progress row's right side is empty.
- **Edge states** (copy in spec §4): "Updated 9:42 PM" in `--text-muted` under the progress row when stats are stale; "Hasn't played yet" and "Not playing" replace the progress row's right side (the meter stays at 0).
- **Where it lives:** `LiveStatsSide` draws the tile from a `LiveView` (`web/lib/live-stats.ts`, which holds every rule above); `StoryCard` takes it as `live` and both Stories and the pick sheet pass it. The first stats side a user sees on a page logs `flag_exposure` (`live_stats`).
- **Screen readers:** the tile reads as one summary (away team first, like the tile: "Celtics 74, Knicks 78, 6:20 left in the third quarter. Brunson 18 of 25 points, 7 to go."); the meter itself is `aria-hidden`. No live-region announcements on each poll.

### Around the card

- **End card:** an 11th slot between #10 and #1. The carousel still loops, so swiping past the end card goes to #1. Layout follows the canvas EndCard board: the story card's 7px foil frame in gold (`--reward-deep` → `--reward` → `--reward-deep`, 135°) with the sheen on top, a `--surface` inside with a `--reward-soft` glow at the top, and content top-aligned and left-aligned. It opens with a 64px icon tile (20px radius, `--surface-2`, `--reward-deep` edge, gold icon), then the heading (28px) and a 14px `--text-3` line. Two variants:
  - **Some unseen:** stacked-cards icon. "N storylines left" / "You swiped past these. Tap one to jump back." Shortcuts to up to 3 unseen cards (48px rows: player name in Barlow 17/800 caps, "#slot · line" under it, a chevron), then "+N more".
  - **All seen:** check icon. "All caught up" / "You've seen all N storylines. New ones drop tomorrow morning." Stat tiles "Picks today" ("4 of 10") and "If all hit", then a primary (blue) "Track my picks" button: gold stays on the frame and icon, since a regular CTA is never gold (§2).
  - "Seen" means the card was the active card on this device on this storyline day.
- **Story ticker** (STO-147) sits under the carousel: one mini chip per story, plus a **Wrap up** chip for the end card. It follows the cards, and a tap on a chip moves the cards to that story (a tap never picks). It is not a second carousel: each chip's place comes from the active card, measured the short way round the loop, so the strip can't drift out of sync. A chip that wraps round the loop jumps instead of sliding across the strip.
  - **Compact, to keep the card above the tab bar (Michael, Dec 8; STO-185):** on a short screen, chips are 100 × 32px (`--radius-control`, 108px step), not the canvas's 140 × 48; each chip's tap area is stretched to 44px tall. On taller screens they grow, keeping their shape, to 125 × 40px (§3 Size), with the disc, line and Wrap up text scaling with them. Edges fade over 9%. 10px between the card and the chips and 12px from the chips to the tab bar on a short screen, growing to 16 and 20px. The gap above is the tighter one because the chips belong to the card above.
  - **Hidden below 684px of viewport height** (iPhone SE and short Safari windows): there is no room under the card there, so the cards show alone. STO-186 (cards that size themselves to the screen) can bring it back.
  - Chip: headshot and line only (Michael, Dec 8: the name is already on the card above; it stays in the chip's accessible label). A 28px headshot disc on the team secondary with a 2px primary ring, like the pick cells, falling back to the jersey number (or initial) on the primary; then the line in Barlow 15/800 caps. The chip sits on a `teamGlow` gradient from the primary to the secondary.
  - Current chip: centered, with the card shadow and a `--text` border (a picked current chip keeps its YES/NO border).
  - Picked: border in `--yes-text` or `--no-text`, plus a 16px outlined Y or N badge on the top-right corner (`--bg` fill, letter and edge in `--yes-text`/`--no-text`; small text never sits on a filled `--yes`/`--no`, §7). Never color alone; the accessible label says "picked YES".
  - Skipped (seen on this device, not current, no pick): 55% opacity.
  - **Wrap up** (`--reward-border` edge on `--reward-deep`, the end card's stacked-cards icon in gold) sits left of #1, because the carousel loops.
  - Only chips within 2 of the current one take focus or reach screen readers; the rest are off screen. Tap only in v1: dragging the strip itself is not built.
- **Empty states** replace the carousel. They never show an error or a blank screen:

| Situation | Headline | Supporting line | Also shows |
|---|---|---|---|
| Waiting for today's storylines | "Today's storylines are on the way" | Today's slate, e.g. "9 games tonight · first game 7:00 PM"; until the slate is built (STO-18), "Fresh stories drop every morning. Check back soon." | — (the balance pill glows while the claim is available, §6) |
| Running late (not published by 12:00 ET, or the pipeline failed) | "Today's storylines are running late" | "We're still picking tonight's best stories. Check back soon. They'll show up here on their own." | "See my open picks" button (the balance pill glows while the claim is available, §6) |
| No games today | "No games today" | "Back tomorrow." | — (the balance pill glows while the claim is available, §6) |

  - **One frame for every full-screen message** (Michael, Dec 10): the Stories empty states, the My Picks empty state, the Leaders empty board and the shared coming-soon frame share `MessageScreen`, so the icon tile lands at the same height on every tab. The frame centers a fixed block sized for the tallest content (a two-line headline, a three-line line and a button) between the header and the tab bar, and content hangs from that block's top: shorter copy leaves more room below instead of sliding the tile down. Only the Leaders trophy tile is gold (§2) and only the Christmas Eve tile is holiday green; every other tile is neutral (Michael kept the gold, Dec 10).
  - Layout (canvas board "Storylines running late", STO-196): in that shared frame, an 88px tile (`--radius-card`, `--surface-2`, `--border`) with a neutral 40px icon (clock; calendar for no games; the canvas's gold clock stays neutral, since gold is reserved, §2), the headline (26px, 800), the line (14px, `--text-3`) and, on running-late, the secondary "See my open picks" button. No copy names a publish time, so it stays true when the schedule moves.
  - **Christmas Eve** (Michael, Dec 17, STO-246; canvas board XmasC): on a storyline day of Dec 24, an empty Stories screen shows this instead of the regular empty state (cards, if any, still win). Same frame; the tile is `--holiday-tile` with a `--holiday-border` edge, holding a tree stroked in `--holiday` with ornaments in `--yes-text`, `--no-text` and `--reward-light`, a `--reward` star and `--holiday-glow` around it. Still snow (`--snow` specks at fixed spots, `aria-hidden`) sits behind the top of the screen and keeps clear of the text; it never moves (Motion, §2). Headline "No games, just eggnog"; line "Close the app, hug your people, eat something you'll regret. Tomorrow's stories will be under the tree in the morning. Merry Christmas Eve!"

### Half sheet and list view

Designed now, built after v1. v1 has no way into the List view (§6, STO-185).

- **List row:** a mini card with a team-color gradient, a 48px number circle, a display-only price bar and a one-line blurb. The one-line blurb is a separate short blurb (about 48 characters).
- **Half sheet:** opens when a row is tapped. About 74% of the screen height, `--radius-sheet` on the top corners, a grabber, `--scrim` behind (.62 over the list), glass surface. It holds the real `StoryCard`, and picks happen there.

## 4. Price and payout display

- **Prices are whole percentages:** "58%". Never "¢", "58c", decimals or odds formats ("+150", "1.72").
- **Each button shows its own side's ask price.** YES and NO don't have to add up to 100%.
- **Buttons are price first:** the price numeral ("58%") is Barlow Condensed 24px/800, with the side label (YES or NO) in Barlow Condensed 15px, uppercase, 0.06em tracking.
- **Payout = `round(500 × 100 ÷ price_cents)` cents.** One rounding rule, used everywhere. Only use the shared helper; never recompute it in a component.
- **Payout line, before a pick:** "$5 pick · YES pays $8.62 · NO pays $11.90".
- **Payout line, after a pick:** "$5 pays $8.62 if it hits". No side or price: the chosen button already shows them.
- **Money display:**
  - Payouts, refunds and stakes always use two decimals ("$5.00", "$8.62"), except a whole stake inside a short line ("$5 pick", "$5 pays $8.62 if it hits").
  - Balances use no decimals when whole ("$100") and two decimals otherwise ("$3.20").
  - No minus or plus signs. Direction is shown by the word (Won, Lost, Refunded) and its color.
  - The one exception is My Picks' **Return** stat and the pick sheet's Return tile (Michael, STO-213, STO-251): a running total has no word to carry its direction, so it is signed, two decimals, in `--win` or `--loss`: "+$3.62", "−$5.00" (a true minus, U+2212, read as "minus"), and "$0.00" unsigned in `--text`. Past $1,000 it goes compact like Volume ("+$1.2K"). The sign is the cue that isn't color (§7). `formatSignedMoney` in `web/lib/money.ts`.
  - Totals that can grow large (My Picks **Volume**) use the balance format under $1,000, then one decimal with K or M, rounded down: "$1.5K", "$2.3M" (`formatCompactMoney`).
- **The confirmed price is the server's.** After a pick, show the price `place_pick` returned, not the one that was on screen.
- **Live price refresh:** update the number in place, with no animation, flash or announcement on each tick.

## 5. Copy rules

- **Say "storylines" or "stories," never "deck" or "pack."**
  - Screen titles, in the header row (STO-172): Stories "Storylines", Picks "My picks", Leaders "Leaderboard".
  - Tabs: Stories · Picks · Leaders (STO-15, STO-171; Leaders ranks by Return, §6; the list view returns after v1, STO-185).
  - CTAs: "Open today's stories".
- **Keep the app sport-agnostic outside cards.** Say "game," "when the game starts" and "first game," not "tip-off," "NBA" or "court." Sport terms are fine inside a card (line, stat, blurb, status).
- **Use prediction-market words, not betting words.** Say "pick," "YES/NO," "pays," "price." Never "bet," "wager," "odds," "over/under," "parlay," "cash."
- **Don't push the money framing:** no "play money" disclaimers, and no starting-balance pitch in onboarding.
- **Welcome screen:**
  - Headline: "The best stories in sports, one pick at a time".
  - Three steps: read why it matters, pick YES or NO, picks lock when the game starts.
  - CTA: "Play now".
  - Layout (the canvas's first-open artboard, STO-183): the wordmark (gold open book plus "STORYLINE", Barlow 22/800, 0.08em) at the top, then the headline as a 34px hero (800, -0.03em; the one title above 26px), the steps in 28px numbered circles (neutral numerals, since gold is reserved), the name field (52px input and shuffle), and Play now pinned to the bottom at 54px.
- **Blurb voice** (written into the curation prompt, STO-149):
  - Sound like a group chat with betting buddies: casual, informative, a little shit-talking, hype for players. Not AI-sounding.
  - Hook first, at most 2 stats, about 220 characters (200 until STO-169).
  - Trash talk aims at lines, matchups and teams. Never joke about injuries, family or personal hardship: negative stories are told straight. Good personal stories (a new baby, a scramble to make the game) can be hyped (STO-140).
  - Only use the facts supplied (ADR-014).
  - Ban em dashes, "Tonight,", "buckle up" and triads. Never "guaranteed" or "free money".
  - The list view needs a separate short blurb (about 48 characters).
- **Errors are plain and specific,** for example "Use at least 4 characters." Never "Something went wrong" when the cause is known.
- **Fixed strings:**
  - Claim (the spin, STO-248): "Spin for daily reward", "Spin", "Not now"; after: "You won $X!", "Come back tomorrow for another.", "Done". "$X added" (screen readers only, since STO-224). Glowing pill's label: "Balance $X. Your daily spin is ready".
  - Failed spin: "Couldn't spin. Check your connection and try again." / "Couldn't spin. Reload the page and try again." (signed out) / "Couldn't spin. Try again." (anything else).
  - My Picks empty state: "No picks yet", then "Find a storyline you believe in and make the call." and the primary "Open today's stories" button, in the same centered tile layout as the Stories empty states (§3, STO-196). Its tile icon is the Picks tab's receipt (neutral, not gold), so the screen matches its tab (STO-226).
  - Coming soon: "[Feature] coming soon", split over two lines, then one line on what's coming. No screen uses it since the Leaders Wins and Volume tabs started ranking (STO-267).
  - Leaders, empty board: "No leaders yet", then "The board fills in as picks settle. Get one in today and you could open at #1." and the primary "Open today's stories" button.
  - Leaders, your pinned row: the gap to the next rank up in the tab's unit, "$1.36 behind #13" (Return), "2 wins behind #3" / "1 win behind #3" (Wins), "$12.00 behind #3" (Volume, two decimals like Return's gap), "Top of the board" at #1, and "You join the board once a pick wins or loses" before you're listed.
  - Failed pick (STO-17): "Couldn't place that pick. Check your connection and try again." / "...Reload the page and try again." (signed out) / "...Try again." (anything else). A refused pick (after tip-off, ruled out, paused, price delayed) is not an error: the card shows that state.
  - Out of funds, when the claim's status couldn't be loaded: "You need $5 to pick. You have $X."
- **Display name:**
  - 4–20 characters: letters, numbers and underscores.
  - Unique without regard to case. Reserved: admin, storyline, mod, support.
  - Pre-filled with a suggestion, with a shuffle button.
  - Each failure has its own message: too short, too long, invalid characters, taken, not available.
  - A valid name shows the muted hint "4–20 letters, numbers or underscores", never "Available". Taken and reserved names are only known when the name is saved (Play now), so the field can't promise a name is free (STO-182).

## 6. Screens and flows (v1)

- **First open:** the welcome and name screen comes before any cards (STO-35).
- **Header:** one row. The screen title on the left (26px, 800); on Stories, a date line above it (12px, 600, uppercase, 0.12em tracking, muted) showing the storyline day from the database (`storyline_today()`), e.g. "SAT, NOV 14". The storyline day and the calendar day match because the stories are for that day's games. On the right, a balance pill and an avatar, 8px apart, both 48px tall (the avatar's tap area clears §7's 44px). The balance pill (22px, display font) is sized to the amount and is not a live region; it reads "Balance $X". It's not tappable, except while the daily claim is ready (see Daily claim below). The avatar is a glass ring (`--surface-2`, `--border`) around a 36px neutral disc (`--surface-raised`, text `--text`; gold stays reserved, §2) holding the first two characters of the name, uppercased. It opens the profile sheet, which shows the full name; its label is "{name}. Your profile". The sheet is read-only (STO-207; it replaced STO-184's edit-name sheet): names are permanent for now. It hugs its content: the drag handle, then the name as plain text (26px, 800, the dialog's title; no "Your name" title, no field, no hint); a row of stat tiles: Balance, Record (settled won–lost, voids left out, the same count as My Picks), and Playing since (the profile's created date in ET, e.g. "Nov 14"); and the note "Your picks and balance live in this browser. Clearing it or switching phones starts you over." No close button and no Save name: it closes by tapping the scrim, swiping down or Escape. A tile whose data can't be loaded is left out. The name itself is not shown in the header, so a long name can't crowd the title or stretch the pill.
- **No Cards / List row (STO-185):** the card sits right under the header. The "Cards | List" switch and the "N of 10 picked" count were cut because on a phone (iPhone Safari with its toolbars, about 683px tall) they pushed the card under the tab bar. When the list view ships after v1, its way in comes back with it.
- **Tab bar:** a floating liquid-glass pill (§2 Glass), not a full-width bar: an 18px icon beside a label for each of the three tabs, all three the same width. The current tab sits in a clear glass lens with a gold icon and `--text` label; the others are `--text-2` (brighter than `--text-muted`, since the thinner glass lets color through). Switching tabs slides the lens across (§2 Motion); under reduced motion it moves at once. Icons: Stories an open book (Lucide `book-open`, the brand mark's book; Michael, Dec 10, STO-227, over the old speech bubble), Picks a receipt with a dollar sign (Lucide `receipt`; Michael, Dec 10, STO-226, over the old check), Leaders bars. The icon paths live once in `web/lib/tabs.ts`.
- **Width:** the app is one centered 390px column on any window; the card carousel shows its neighbors as a ~33px peek.
- **Daily claim (STO-22):** once per storyline day (03:00 ET rollover), any time that day, never on the storyline day the user signed up (they start with the full $100; Michael, Dec 9). The rules live in `claim_status()` and `claim_daily()`; the app does no time math.
  - **Modal (the daily spin, STO-248; canvas row "Daily claim: spin to collect", variant B):** on the first visit to Stories of the storyline day while the claim is available, a modal opens over the Stories screen: a 240px prize wheel, "Spin for daily reward", the gold "Spin" button and "Not now". No hint or odds text (Michael, Dec 15). Spacing: wheel to title 20px, title to Spin 24px, Spin to Not now 4px. The `--reward-glow` light from the top edge fading to `--surface` by 62% stays. The wheel has ten equal slices alternating `--surface-2` and `--reward-soft` with `--reward-border` dividers and `--reward-light` amounts, a `--reward` rim with pegs, the brand book in the hub and a `--reward` pointer at 12 o'clock. Slices are equal; the weighting is in the server's pick (ADR-028). Amounts come from `claim_status()`; six amounts use the designed order ($5 ×3, $10 ×3, one each of the rest, no equal neighbors). Spin, or a drag or flick on the wheel, asks `claim_daily()` for the amount. A flick's speed never changes the result. The wheel then turns (§2 Motion) to a slice showing it, which fills `--reward` with `--reward-ink` text. Then: "You won $X!", "Come back tomorrow for another." and a gold "Done". The balance roll (below) plays after Done, so it isn't hidden behind the modal. The wheel is hidden from screen readers; the Spin button is the accessible way to spin, and the title says the result. It shows at most once per day across devices (`claim_modal_shown` in the events log, not browser storage). Before a spin, Escape, the scrim and "Not now" all count as Not now (`claim_modal_dismissed`). After a win they count as Done (the money is already paid). While the spin request is in flight the modal can't be closed.
  - **Glowing balance pill:** while the claim is available, the header's balance pill turns gold on every tab and in every Stories state (cards, waiting, running late, no games): `--reward-soft` fill, a `--reward` edge, `--reward-light` amount and `--shadow-reward-glow`. It becomes a button labeled "Balance $X. Your daily spin is ready" that opens the modal. The glow pulses gently (Michael, Dec 9; Motion, §2), and holds still under reduced motion. It replaces both the slim claim strip (Dec 7) and the gold "Collect" chip on the pill (Dec 8, Michael): the pill keeps its size, so the header still fits one row at 320px and the card loses no height. The empty states don't carry their own claim box.
  - **Out of funds:** while the claim is available, the card's "Spin to keep playing" button opens the spin modal (§3). It used to collect straight away, but the amount is only known once the wheel is spun.
  - Collecting updates the balance in place with no toast (it covered the ticker and tab bar on iPhone; Michael, Dec 10, STO-224). The pill stops pulsing and stays gold while the amount rolls up from the old balance (§2 Motion), then eases back to plain over `--motion-sheet`. Screen readers hear "$X added" once from a hidden polite status, and the pill reads the new "Balance $X". If another tab or device already collected, nothing is added and the claim just goes away.
- **My Picks:**
  - **Stats** (STO-213, Michael Dec 8; replaced the Record / Net / Open stats): three stat tiles in a 3-column row (`StatTile`, 8px apart, the same tile as the profile sheet; Michael kept the tiles): **Record** (settled won–lost, voids left out, the same count as the profile sheet), **Return** (settled picks only: cash back minus cash staked, the ledger's net; signed and colored, §4) and **Volume** (every stake, open and settled, voids and free credits included; compact past $1,000, §4). No avatar or name above them (Michael Dec 9, STO-215: the header avatar already opens the profile). No followers or following. No new query: all three come from the pick rows the page already loads, written by `settle_market` with the ledger.
  - Then **Tonight**, then **Settled**, 24px below the header. Each section is a heading and a stack of **pick cells**, 8px apart (no shared container, no dividers).
  - **Pick cell** (`PickRow`): its own rounded cell (`--radius-tile`, `--border-subtle`, min 76px, 12px padding) with a two-color team gradient across the whole cell (Michael, Dec 8: the first version faded to plain surface by halfway): a 100deg linear gradient holding the team primary for the first 25%, blending to the secondary by 75% and holding it to the edge. Each end is that team color mixed into `--surface` by `teamGlow()` in `web/lib/team-contrast.ts`, which starts at a 40% mix and steps down by 5% until `--text-muted` holds 4.5:1 on it, so light colors (Spurs silver, Lakers gold, Nets white) come out fainter; a test checks `--text`, `--text-muted`, `--win`, `--loss` and `--void` on both ends for all 30 teams (the blend between two passing ends passes too). Left to right: a 48px headshot disc (team secondary fill, 2px ring in the primary, ESPN headshot or the initials when there's none or it fails to load, `alt=""`); the player (15px, 600) over the market line "25+ PTS · YES at 58%" (13px, `--text-muted`; Michael tried a YES/NO chip and kept the plain line); then the status and detail on the right. Tonight's picks show what they pay under the status, with the whole stake as in the card's payout line: "$5 pays $8.62". A live pick's status is "● LIVE · Q3" (the period, or HALF / END Q3 / OT; Michael, Dec 18, replacing "LIVE · 71%"), with "$5 pays $X" under it as before (the payout matters; Michael, Dec 18).
  - **Live ring** (v1.1, STO-23; mocks `live-stats/picks-latest-{320,402}.png`): on live and settled cells the headshot disc shrinks to 42px inside a 56px, 270° gauge ring (open at the bottom, 3.5px stroke) that works like the card's meter: the same track, line mark, zone colors, team-color fill rule and snap to the end once the line is reached. The market line becomes the progress line: "18 PTS · 7 to go", NO pick "9 REB · 2 to spare", YES or no pick past the line "33 PTS and counting", NO pick that went over "11 REB… look away" (Michael). Settled cells keep a frozen ring and read "Finished with 31 PTS". Upcoming cells keep the plain disc and market line. **Small phones** (viewport under 360px; Michael, Dec 18): the payout stays and the progress line goes, so the cell keeps the market line under the name; the ring still shows progress, and the pick sheet has the full tracker. At 375px and up everything fits (`live-stats/picks-widths-320-375-402.png`).
  - Tapping a cell opens its **pick sheet** (below).
  - Row statuses match §3: live ("● LIVE · Q3", "$5 pays $X"), upcoming (the time, "$5 pays $X"), "Pending" (the result isn't in yet; short for the card's "Result pending", Michael Dec 7), Won (the payout, no "paid": it's implied, Michael Dec 7), Lost, "Ruled out" (detail "$5 refund pending" until the market voids, then "$5.00 refunded"), "Didn't play" with "$5.00 refunded" (the amount, like Won and Lost; Michael, STO-213).
- **Pick sheet** (STO-251, Michael Dec 18; mocks in project files `pick-sheet/final-*.png`, `states-*.png`): tapping any pick cell opens a glass bottom sheet (the profile sheet's `Drawer`). The cell is a button ("opens a dialog").
  - **Header:** the matchup, picked player's team first ("PHI vs BOS", 15px, 700, the dialog's title) over the game's ET date ("Thu, Dec 18", 12px, muted). No "Storyline #X of Y", no title bar, no X: it closes by dragging down (the sheet follows the finger and settles with vaul's spring), tapping the scrim or Escape.
  - **Card:** the real `StoryCard` in the pick's current state, built by the same `buildDeck` as Stories, so the two always agree. During and after a game it opens on the same stats side as Stories, with the flip button to the story (STO-256, Michael Dec 19); only the sheet's own game streams over Realtime while it's open, and a card with a stats side keeps its footer row for the flip (488px). Otherwise it drops its footer (`compactFooter`), since the tiles carry the money, and gives that row back (452px tall). Footers that explain something stay at full height (488px): "Ruled out" and "Didn't play" (their badges are icon-only), Paused and Price delayed. The sheet has 10px sides so the card fits a 320px phone unscaled. It fits itself to the part of the screen the browser shows (iPhone browsers can draw their bottom toolbar over the page): it sits above the toolbar, and when the receipt wouldn't fit, the card shrinks just enough, down to 90%; past that the sheet scrolls (STO-260). At 90% the card's 11px labels draw at about 10px, an accepted exception to §2's 11px floor for this case only.
  - **Tiles:** three `StatTile`s, 8px apart: **Stake** · **Payout** / **Refund** / **Pays** · **Return**. Won: Payout (the pick row's), Return "+$3.62" in `--win`. Lost: Payout $0.00, Return "−$5.00" in `--loss`. Voided (Ruled out, Didn't play): Refund $5.00, Return $0.00. Anything unsettled: Pays (what it would pay), Return "Pending" in `--void`; a ruled-out pick waiting for Kalshi's void reads Refund and Return "Pending". No "Now" tile: the live price is on the card's buttons (Michael). Labels stay put: "Return" ties to the My Picks stat (Michael). Free-credit picks (not built) should read Stake "Free" so Return adds up.
  - **Picked line** under the tiles: "Picked YES at 58% · Thu, Dec 18 · 2:41 PM ET" (12px, muted): the pick's own price and when it was made, which the list doesn't show (Michael).
  - **Halo:** won and lost sheets glow from behind the card (`--halo-win`, `--halo-loss`, the softer loss); every other state stays neutral (Michael picked the halo over a top-edge glow or full wash).
  - **Data:** loaded with My Picks (Michael, Dec 18): the page reads the full card rows for the user's own picks, so the sheet opens instantly. If history ever gets long enough to fetch on tap instead, the loading skeleton and "story couldn't load" states are mocked in `states-*.png`.
- **Leaders tab** (STO-236, canvas board B2; Michael, Dec 15-16): ranks everyone with a won or lost pick by Return (the Picks tab's settled net), Wins (won picks) or Volume (stakes on settled picks, voids and free credits included; open picks count once they settle), all-time, from `leaderboard(category)` (STO-267, Michael Dec 20). The three tabs list the same people. Ties share a rank (1, 2, 2, 4) and sort by name. Top 100 (`leaderboard_size`), plus your own row.
  - **Category tabs** under the header: underline text tabs Return · Wins · Volume, left-aligned, 24px apart (14px at 320, 17px from 360px, 600). The active one is `--text` over a 3px `--text` bar; the others `--text-muted`. A `--border-subtle` hairline runs under the row, screen edge to edge. Each tab is the same board with its own number: Return signed and colored (§4), Wins a bare count and Volume compact money (§4), both in `--text` since neither is a gain or a loss.
  - **Podium:** #2, #1, #3 left to right (DOM and screen-reader order stays 1, 2, 3), #1 raised. Each step is a tile that fades from `--surface-2` into `--bg` (no border, `--radius-tile` top corners) holding the name (14px, 600, truncates) and the Return (Barlow, 28px). The avatar overlaps the tile's top: a neutral initials disc (`--surface-raised`) in a 3px medal ring, 92px for #1 and 72px for #2 and #3, with a rank badge on its bottom edge (`--medal-ink` numeral on the medal). Medals follow rank, so a tie for #2 shows two silvers: gold (`--reward`, plus `--shadow-podium-gold`), `--medal-silver`, `--medal-bronze`.
  - **Rows** (#4 on): straight on `--bg` with `--border-subtle` hairlines, 64px: rank (15px, `--text-muted`), a 44px initials disc, the name (16px, 600) and the Return (Barlow 24px), right-aligned.
  - **Return** shows only Return (no record), signed and colored as on the Picks tab (§4): `--win` above zero, `--loss` below, `--text` at $0.00.
  - **Your row** is pinned in glass (`glass`, `--radius-card`, `--shadow-pill`) 10px above the tab bar on the Return tab, whether or not you're also in the list: rank (or "–"), your disc and name, the line from §5, and your Return. The list pads its bottom so its last row scrolls clear of it.
  - **320px:** the B2 board's scale-down (Michael, Dec 15: the 402 type felt clunky): row names 14, values 19, 34px discs, 54px rows; podium avatars 60/48, names 12, values 19; tabs 14. Sizes step up at 360px.
  - **Empty board:** the shared message frame with the gold trophy tile, "No leaders yet", its line and the "Open today's stories" button. No pinned row.
  - Avatars are initials until profiles have pictures. The header still truncates "Leaderboard" at 320 (open).
- **List view:** designed (§3) but ships after v1, with no entry point in v1.

## 7. Accessibility minimums

- **Contrast:**
  - Body text ≥ 4.5:1.
  - White on filled `--yes` or `--no` is about 4:1, so it's allowed only for large text: ≥ 18.66px bold or ≥ 24px regular.
  - Never put small text on those fills.
- **Never use color alone.** Every result, state or side also has a word or symbol (Won/Lost, YES/NO, the badge). A picked pick button needs no ✓: its solid fill and larger label set it apart from the greyed side without hue (also under the grayscale on Ruled out and Void cards). Picked chips in the ticker carry the letter Y or N.
- **Touch targets ≥ 44 × 44px**, including icon buttons, dots that act as controls, and the sheet's close button.
- **Use real elements:** `<button>`, `<a href>`, `<input>` with a `<label>`. No click handlers on `div` or `span`.
- **Pick buttons use `aria-pressed`.** Disabled buttons are actually `disabled`, not just styled that way.
- **Focus:** a visible focus ring on every interactive element. The modal and the sheet trap focus, close on Escape, and return focus to whatever opened them.
- **Announcements:**
  - Toasts, pick confirmations and form errors use a polite live region.
  - Price ticks are never announced.
- **Peeking cards** are `inert` and `aria-hidden`. Only the active card can be reached by Tab.
- **Icon-only buttons** have an `aria-label`. Decorative SVGs are `aria-hidden`.
- **Motion:** `prefers-reduced-motion` is respected (§2 Motion).

## 8. Decided / still open

**Decided** (enforced in the rules above)
- shadcn components restyled with our tokens. `/dev/components` is the catalog. Storybook comes in v1.1 (STO-42, 43, 44, [ADR-026](decisions/026-design-system-shadcn-tokens-dev-catalog.md)).
- One `StoryCard` with a `state` prop. Picks are final, one per card, $5.
- End card in the loop. "Done" means seen all 10, not picked all 10 (STO-16, 20).
- "Ruled out" never refunds until the market voids (STO-14, ADR-004).
- Price delay: picks pause past `max_price_age_seconds` (15 minutes), enforced in `place_pick` (STO-41). Prices are assumed current until then (STO-177).
- **Brand review (STO-58, ADR-025):** card style A, "modern foil", in v1; style B (stats flip) with v1.1 stats. ESPN headshots with a number-circle fallback. No team logos in v1 (live scoreboard only since STO-262).
- Inter for screen titles and CTAs, Barlow on cards. Glass surfaces. Price-first YES/NO buttons. A ticker of story chips replaces the page dots. The list view is designed for after v1.
- **Deferred to v1.1:** stake tiers (Coin flip / Gut call / Lock), a detail sheet with fact bullets, the "price moved" confirmation.
- **Live stats (STO-23, Michael Dec 18):** a stats side that the card opens on during a game, with a flip to the story; meter zone in `--win`/`--loss` by pick side, fill in team colors; a ring on live pick cells (§3 Live stats side, §6). Still open: the pre-game stats side (last 5 games).
- The daily claim is in v1, as a once-a-day modal plus the glowing balance pill in the header, the same on every tab and Stories state (STO-22). The pill replaced the slim strip (Dec 7) and the gold Collect chip (Dec 8), which had replaced the big banner on empty states and the "Collect $10" pill in the old Cards/List row.
- **Claim day = storyline day.** The claim opens at the `storyline_day()` rollover (03:00 ET by default, configurable via STO-48) and expires at the next one. Because the hour can change, UI copy says "today" or "tomorrow," never a clock time.

**Still open**
- **Picked pick-button label size:** §4 asks for a 15px side label, §7 forbids small text on filled `--yes`/`--no`. STO-43 shows the label at 19px bold (large text) on the picked side only. Confirm, or change §4.
- **"Paused" state:** spec §4 shows a paused market as "Ruled out." This file splits it into its own "Paused" state. Confirm.
- **Headshot hosting:** ESPN URL on the player row (default) or a mirror in Supabase Storage. Michael hasn't confirmed (ADR-025).
- **Team logos:** only on the live scoreboard (STO-262, Dec 20).
- **Contrast on team colors** has a rule (§2, STO-148, STO-151) that passes for all 30 teams in the table, sheen included. Still open: Michael's visual check on real cards.
