# ADR-025: Card style A now, ESPN headshots with a number fallback

**Status:** Accepted · **Date:** 2026-12-04

## Context
Storyline cards should feel like modern trading cards in the app's dark, glassy look (docs/design.md, Brand). The STO-58 brand review had to settle two things before STO-42 locks the design tokens: how the card is styled, and what image sits in its art area. Both are costly to change once the card component and the worker's player data exist.

## Options considered
**Card style**
- **A, "modern foil" (chosen for v1):** team-color foil border and art area, gold divider, static diagonal sheen.
- **B:** the same front, plus a back-of-card stats flip. It needs stats v1 doesn't have, so it would ship half-empty.

**Player imagery**
- **ESPN headshots, with a number circle in team colors as the fallback (chosen).** Headshots make the card feel like a card, and the fallback covers a missing URL or a failed image.
- **Number circles only.** Nothing to host or break, but a flatter card.

**Headshot hosting**
- **Store the ESPN URL on the player row (default).** Cheap and simple. It depends on ESPN staying up and the URL pattern staying stable.
- **Mirror images into Supabase Storage (upgrade path).** Stable and fast, but more worker code.

**Team logos**
- None appear in the v1 designs. This was not a formal decision.

## Decision
1. **Style A ships in v1. Style B joins in v1.1** with the stats experience.
2. **The art area shows the ESPN headshot,** falling back to a number circle in team colors when the URL is missing or the image fails.
3. **Headshots are stored as an ESPN URL on the player row.** Mirroring to Supabase Storage is the upgrade path. Michael hasn't confirmed this choice. The URL pattern and the jersey-number source are unverified, so STO-148 checks them in the worker (ADR-003).
4. **No team logos in v1.** Revisit if they're wanted. *Revisited in STO-262 (Dec 20): logos on the live scoreboard only.*
5. **Licensing isn't a concern** for this non-commercial side project.
6. **The flip gesture is reserved for style B,** so nothing else in v1 uses it.

## Consequences
- Needs a static 30-team color table and a text-contrast rule (luminance-chosen text, darkened light primaries). Contrast isn't yet verified for light teams such as the Lakers' gold (STO-148).
- Cards stay readable with no image at all, so the fallback is a normal state and `/dev/components` shows it.
- Headshot hosting is a link now and a mirror later. If ESPN changes its URLs, headshots fall back to number circles until the worker is fixed.
- Style B needs no rework of style A: it adds a back face when the stats exist.
