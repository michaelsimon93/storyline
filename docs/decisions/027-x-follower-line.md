# ADR-027: A follower line for X accounts, from Grok's counts, shown before it filters

**Status:** Accepted · **Date:** 2026-12-10 · Amends ADR-024 rule 2

## Context
On Nov 25 Michael chose no follower threshold: every account Grok pulls from starts unreviewed, and he approves or rejects it. On Dec 10 he rejected five low-quality accounts from one report and asked for a threshold. Unreviewed posts never reach a blurb (ADR-024), but they still shape discovery, and every one of them costs Michael a review.

We checked where a count could come from. `x_accounts` has none. The saved Grok responses carry no author data (`x_users_fetched` was 0), and xAI's `x_search` has no follower filter, only handles and dates.

## Options considered
- **X API user lookup.** A real count from X's own API, at about $0.01 per account. It needs an X developer app, credits and a new worker secret.
- **Grok reports the count (chosen, Michael).** We add one field to the answer schema. There's no new API and no new cost, but the number is Grok's word and hasn't been checked.

## Decision
1. Each post in Grok's answer carries `author_followers`, either a whole number or null. The schema uses `anyOf`, which xAI documents as enforced. The parser keeps only whole, non-negative numbers; anything else counts as unknown.
2. `x_accounts.followers` keeps the last count Grok gave and `followers_seen_at` records when. A run with no count keeps the old one.
3. The line is `x_min_followers` in app_config, set to 5,000. That's low enough for team beat writers.
4. **Shown before it filters.** The `x_follower_filter` flag starts off, and while it is off the #testing report only shows each account's count. Michael checks a few counts against X, then turns the flag on. With it on, a post from an unapproved account under the line, or with no known count, stores no signal. Accounts under the line are counted in the report but not listed. Accounts with no count are listed separately, so a good account isn't lost without anyone seeing it.
5. Approved accounts are exempt: Michael's judgment beats a number. Rejected accounts stay rejected.

## Consequences
- If Grok's counts turn out wrong, the X API lookup replaces them in `parsePost`/`recordAccounts` without touching the filter or the report.
- Every account is still recorded, even ones under the line, so its count is kept and it can still be approved by hand.
- Turning the filter on isn't retroactive: signals already stored as unreviewed from accounts under the line stay. They can only inform discovery, never a blurb (ADR-024), so this was left as is.
