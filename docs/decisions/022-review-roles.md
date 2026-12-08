# ADR-022: Two review roles; the eng lead approves, Michael merges

**Status:** Accepted · **Date:** 2026-11-15

## Context
Storyline is built by Claude Code agents and directed by one person. Review agents already existed (`reviewer`, `test-adversary`, `ui-reviewer`), but each only advised: Michael read every report and made the call himself. Nothing owned the verdict, nothing checked a PR against its issue's acceptance criteria, and nothing looked back at whether the process was working.

We considered adding more roles (head of eng, head of design) as standing agents. Most of that work was already covered, and more reviewers means more reports to read, not better decisions.

## Options considered
- **Keep advisory reviewers; Michael decides on every PR.** Simple, but he triages every finding, including on trivial PRs.
- **A review lead approves, Michael merges everything.** One verdict to read, and he still sees every change.
- **Split merge rights by risk:** the review lead merges low-risk PRs (copy, styling, tests, docs) and Michael merges anything touching money, schema, RLS or the worker. Less of a bottleneck, but he reads less of the code, and v1 is almost all high-risk paths.

## Decision
Two review roles, modeled on a real team:
- **`qa`** (was `test-adversary`): proves the PR does what its issue asked, by mapping each acceptance criterion to a test, checking for regressions, and trying to break it.
- **`eng-lead`** (was `reviewer`): the required approver. Reviews correctness and security, reads QA's report, and gives one verdict. On approval it hands Michael a plain-language summary, one concept worth understanding, any product calls, and a ready-to-paste approval comment.
- **`ui-reviewer`** stays as a specialist for `web/` PRs.

**Michael merges every PR.** No agent merges. A `/retro` command runs at each milestone and proposes process changes; Michael decides which to adopt.

## Consequences
- Michael reads one handoff per PR instead of two or three reports, and every merge is a deliberate human sign-off.
- The handoff's "worth understanding" line keeps him able to defend each decision without the agent in the room.
- GitHub doesn't allow approving your own PR, and the agents push as Michael, so `eng-lead`'s approval is a PR comment, not a GitHub review. A bot account would fix this if we ever need branch protection on approvals.
- Revisit at the end of v1: if the core loop is stable, move to merge rights split by risk. If `/retro` shows an agent changed no decisions in a milestone, cut or merge it.

## Amendment (2026-11-15): review depth matches risk
Running `qa` and `eng-lead` on every PR cost more than it caught: a two-line docs change went through two review rounds, and three days of work went mostly to process. The roles stay the same; what changes is when they run. Docs-only PRs get no agent review, ordinary code gets `eng-lead`, and only high-risk code (money, security, concurrency) gets `qa` first. Only blockers trigger a re-review. Michael still merges every PR. The table lives in `CLAUDE.md`.

## Amendment (2026-11-17): reviewer models and reading scope
Usage limits were slowing the build, and each review reloaded the full spec. `eng-lead` and `ui-reviewer` now run on Sonnet. `qa` stays on Opus because it only runs on high-risk PRs (money, security, concurrency), where a missed bug costs the most. Reviewers read the diff, the acceptance criteria, and the spec sections and ADRs the issue links, not the whole spec. The PR-time steps moved from `CLAUDE.md` into the `/ship` command so they load only when used. Revisit after about a week of PRs: if usage is still the bottleneck, drop `eng-lead` from ordinary code PRs and keep it for high-risk ones. If a Sonnet review lets a bug through, move that reviewer back to Opus.

## Amendment (2026-12-08): one reviewer, integration tests where they matter (STO-211)
Almost every PR touches `web/`, so `ui-reviewer` and `eng-lead` both ran on nearly everything, each rereading the diff, `CLAUDE.md` and ADRs, and `ui-reviewer` reading all of `design.md`. Separately, any PR touching `worker/` waited about 10 minutes in CI, 9 of them on worker integration tests, even for prompt or parser changes that never reach the database.

Options considered:
- **One reviewer, gated integration (chosen).** `eng-lead` and `ui-reviewer` merge into one `reviewer` on Sonnet that reads the diff once and runs a UI pass only when `web/` changed, reading only the `design.md` sections that pass needs. `qa` is unchanged (Opus, tier 1 only). Banned copy words move to a CI script (`check:copy`), next to `check:colors`, so no agent spends tokens on them. CI cancels a PR's older run on each push and runs worker integration tests on PRs only for the database path (`supabase/`, `worker/src/jobs/`, every worker file that queries the database, integration tests and their helpers and fixtures) or the `run-integration` label. `main` always runs everything before migrations deploy.
- **Self-review and draft-gated CI.** No agent review on ordinary PRs; integration runs when a draft is marked ready. Cheaper, but nothing independent catches `design.md` drift, and the extra draft step slows down the worker PRs that need integration anyway.

Consequences:
- One reviewer report per PR instead of two on most PRs. The UI pass is somewhat shallower than a dedicated reviewer.
- A new worker file that queries the database must be added to the `integration` filter, or a change to it is only tested on `main`. Otherwise, a change to pure logic, parsers or prompts that only breaks under integration is caught on `main`, before the migrate job, not on the PR. Add `run-integration` when unsure. Tier 1 changes still run the full suite locally before the PR (CLAUDE.md).
- Arbitrary Tailwind values aren't in `check:copy`: the tree already has ~20 of them, so the reviewer greps the diff for new ones instead.

## Amendment (2026-12-08): integration tests on every worker PR again (STO-212)
Most of the 9-minute integration suite was Kalshi's 700 ms request spacing running against mocked responses. That spacing is now `app_config`'s `kalshi_request_interval_ms`, which the test database sets to 0, and the suite runs in about a minute. At that speed the PR-only path filter and `run-integration` label from the amendment above save little and cost a file list someone must keep current, so they're gone: worker integration runs on every PR that touches `worker/` or `supabase/`, as before. Stale-run cancelling, `check:copy` and the single `reviewer` stay.
