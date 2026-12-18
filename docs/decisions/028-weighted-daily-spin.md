# ADR-028: The daily spin's amount is picked by the server from a weighted odds table

**Status:** Accepted · **Date:** 2026-12-17 · Changes the STO-22 daily claim (spec §5)

## Context
The daily claim was a flat $10 (`daily_grant_cents`). Michael wanted it more enticing: a wheel that pays $5 to $100, with equal-size slices and weighted odds so $5 is most likely (Dec 15–16). Later, streak tiers (ADR-015) should make the bigger amounts more likely. Streaks aren't built now, but adding them mustn't need a refactor.

## Options considered
**Where the amount is decided**
- **In the browser,** then sent to the server. Anyone can call `claim_daily` with their own number. Ruled out: money is decided where it's stored (ADR-023).
- **In `claim_daily()` (chosen).** The pick happens in the same transaction as the ledger row, and the wheel only animates to the answer.

**Where the weights live**
- **One `app_config` row** holding a JSON list of amounts and weights. It reuses the audit and validation we already have, but `app_config` is typed as numbers, strings and booleans, and each streak tier would need another JSON row.
- **A `claim_spin_odds` table keyed by (tier, amount) (chosen).** Each row is one amount and its weight. Check constraints reject a zero weight or a non-positive amount, and changes are written to `config_audit` like settings. A tier is just more rows.

## Decision
1. `claim_spin_odds(tier, amount_cents, weight)`. Weights are relative integers, so one row can be retuned without the rest adding up to 100. Only `base` exists: $5 60, $10 22, $15 9, $25 5, $50 3, $100 1 (about $10.30 a day on average).
2. `claim_spin_pick(tier, roll)` is a pure function of a roll in [0, 1): amounts are walked smallest first and the roll lands in one by cumulative weight. `claim_daily()` passes `claim_spin_roll()`: 52 bits from `gen_random_uuid()`, not `random()`, because any session can call `setseed()` and choose `random()`'s next value (found by qa on PR 148). Tests pass exact rolls to check every edge.
3. `claim_spin_tier(user)` is the one seam for streaks. It returns `base` today; a streak build changes only this function and adds rows.
4. `claim_status()` returns `wheel_cents` (the tier's amounts) in place of `amount_cents`, so the app draws its slices from the table and a retune needs no release.
5. If two claims race, the roll in the transaction that loses is thrown away with its rollback, so retrying can't re-roll a win. `ledger_one_daily` still decides who wins.
6. `grant_claimed` records the amount and the tier.

## Consequences
- `daily_grant_cents` is no longer read by the claim. It stays in `app_config` (the worker's config loader expects it) with its description updated.
- The roll comes from the OS's secure generator through `gen_random_uuid()`, so a user can't see or steer it, even with `setseed()`.
- A wheel layout designed for six amounts lives in the app (`web/lib/spin.ts`). A tier with a different number of amounts falls back to one slice per amount, so the wheel always shows every amount the server can pay.
- The odds can be read only by the definer functions, so the app can't show "the odds" until we choose to expose them.
