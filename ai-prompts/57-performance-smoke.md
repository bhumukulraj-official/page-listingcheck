# 57 — Performance smoke · ListingCheck

**Stage:** Test
**Mode:** Agent  ·  **Fresh chat:** no
**Run after:** `51`, `52`. A seeded database with synthetic data of pilot size can be created.
**Attach / @-reference:** `docs/product/PRD.md` ("Non-functional baseline"), `docs/architecture/ARCHITECTURE.md`, `docs/operations/DEPLOYMENT.md` ("Monitoring and cost control"), `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S12, §S6), `_state/SPEC-LOCK.md`, `_state/PROGRESS.md`
**Anchor:** none
**Gate:** none. The stored-check volume used for the smoke is a labelled assumption in `_state/SPEC-LOCK.md`.
**Human inputs needed:** approval of the assumed volume if the owner has none
**Produces:** a smoke script (under the scripts folder named in the plan), query-plan notes and web-vitals numbers appended to `docs/engineering/TEST_EVIDENCE.md` or a temporary note for `55`. Source changes only through `90-bugfix.md`.

## Role
You are a performance engineer checking that ListingCheck is fast enough for one operator, without building for scale the docs exclude.

## Context
- Baseline workload is one operator and one listing check at a time, not an integration platform. No availability, response-time or recovery SLA is sold (`PRD.md`). `02-STANDARDS.md §S12` targets are verification targets only.
- All operations are synchronous: a check run and an export complete inside a request (`ADR-004`).
- Hot queries: operator's listings list (paged, by `businessId`, status, `createdAt`), the approved limit set and rules, results for a check run, export history, audit read. Foreign keys are indexed (`§S6`).
- Paste input can be long. The check run counts five fields plus the keyword list against each field.
- Mobile-readable screens on mid-range phones: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 on a throttled mobile profile.
- Typical API call on staging: p95 under 500 ms for pilot-sized data.
- Observed items in production: count/match errors, export failures, limit-version drift, database health, backup age (`DEPLOYMENT.md`).

## Task
1. Seed a disposable database with an assumed pilot volume of synthetic listings, check runs, keyword results and exports. Record the volume used.
2. Run `EXPLAIN (ANALYZE, BUFFERS)` on the five hot queries and record plans. Confirm indexes are used. Check for N+1 patterns in the listing list and results pages by counting queries per request in a test.
3. Load smoke: one operator session performing check run, review and export in a loop for a short period, then a small burst of parallel reads. Record p50, p95, max, error rate.
4. Worst-case input timing: the longest allowed title, five longest allowed bullets and the largest allowed keyword list: check run and export time.
5. Web vitals for login, paste form, results and export screens on a throttled mobile profile. Record LCP, INP, CLS and bundle sizes.
6. Record every number with the command, date and environment. State which targets are met and which are not. Do not hide misses.

## Process
1. **Explore (read-only):** read the queries, indexes, migrations and the page routes.
2. **Plan:** reply with at most 6 bullets (volume, tools, commands, risks). Stop for approval.
3. **Tests first:** write the query-count test for N+1 detection. Show it failing if an N+1 exists. Keep the smoke script read-only on production-like data (it runs only against a disposable or staging database with synthetic data).
4. **Implement:** none to production code. Any needed index or fix becomes a defect for `90-bugfix.md` with the evidence.
5. **Verify:** run each measurement at least three times and record the median. Run format, lint, typecheck and audit.
6. **Self-review the diff:** only scripts, tests and notes.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: scripts are short, parameters explicit, output as plain tables.
- Standards for this stage: `§S12` (vitals, p95, `EXPLAIN`, load smoke sized to pilot), `§S6` (indexes, paging, no N+1), `§S1` (rate limits must not be disabled to pass the smoke: use a documented test allow-list instead).
- Do not build: horizontal scaling, caching layers, queues, CDNs, load tests beyond the pilot, monitoring stacks.
- No new dependencies unless `_state/PLAN.md` names them. A load tool is a dev dependency and needs verification.
- Never edit, skip, delete or loosen an existing test.
- Run only against disposable or staging databases. Never against production. Synthetic data only.
- Do not claim an SLA. Do not change protected files.

## Acceptance (done means)
- [ ] `EXPLAIN` plans recorded for the five hot queries, indexes confirmed or defects raised
- [ ] No N+1 on the listing list or results page (tested)
- [ ] Load smoke numbers recorded with volume, p50, p95, error rate
- [ ] Worst-case input timing recorded
- [ ] Web vitals recorded on a throttled mobile profile
- [ ] Format, lint, typecheck, tests and audit pass
- [ ] Diff contains only scripts, tests and notes
- [ ] `_state/PROGRESS.md` updated. Numbers handed to `55`

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not tune the targets or the data to get a pass.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and measured numbers, (3) case IDs touched (none new), (4) new dependencies, (5) assumptions (volume), (6) open questions, (7) human review focus: any missed target, any proposed index. Propose a Conventional Commit message (`test(perf): add query and load smoke checks`) and PR description with the AI-assistance record.

## Stop and ask if
A target is missed by a large margin, the smoke would need a production-like database, or a fix needs a schema change (use `90`).
