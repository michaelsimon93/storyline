# ADR-026: Design system: restyled shadcn blocks, Storyline tokens, a /dev page as the catalog

**Status:** Accepted · **Date:** 2026-12-04

## Context
Every screen needs the same buttons, dialogs and inputs, and design.md says screens only put components together (§1). We needed a foundation for that before the card deck (STO-16) and the Storyline components (STO-43). Retrofitting tokens after screens exist means touching every screen.

## Options considered
- **shadcn, restyled with our tokens (chosen).** Accessible Dialog, Drawer and Input come from Radix, and the code is copied into our repo, so we own it. Risk: it looks like stock shadcn unless the tokens come first.
- **Hand-built components.** Full control, but we'd rebuild focus trapping and keyboard handling ourselves, which is easy to get subtly wrong.
- **A UI kit dependency** (for example MUI). Fast, but its look is hard to bend into a card-first dark brand, and we can't edit it.

For the catalog: **a hidden `/dev/components` page now** versus **Storybook now**. Storybook is better for a public demo but costs build time before v1 exists.

## Decision
1. **shadcn building blocks, restyled.** Button, Dialog, Drawer, Input + Label, Toggle Group, Carousel (Embla) and Toast (Sonner) live in `web/components/ui` and use tokens only. Tailwind's default palette is removed (`--color-*: initial`), so a stock color class fails to render instead of silently looking wrong.
2. **Tokens first.** `web/app/tokens.css` is the one file with raw colors. Plain CSS variables hold the values, and Tailwind v4 `@theme inline` exposes them as utilities. `npm run check:colors` fails CI on a raw color anywhere else. The allowlist is the tokens file, `lib/brand-colors.ts` (the manifest can't read CSS variables; a test keeps it equal to `--bg`) and, later, the team color table (STO-148).
3. **A `/dev/components` page is the catalog for now.** It 404s in production unless `ENABLE_DEV_COMPONENTS=1` (for example on a preview), isn't linked, and is `noindex`.
4. **Storybook waits for v1.1 (STO-44).** A public demo makes sense once v1 exists. Components take props only, so they move over unchanged.

## Consequences
- Screens never carry one-off styles. A missing look means a missing variant on a component.
- Filled YES/NO buttons use 19px bold text, because `--text` on `--yes` is 3.64:1 and on `--no` 4.03:1 (design.md §7). The color-contrast test enforces the 4.5:1 and 3:1 pairs.
- Reversing this means restyling every component, so it's recorded here.
