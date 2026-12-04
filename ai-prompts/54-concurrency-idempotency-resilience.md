# 54 — Concurrency, idempotency and resilience · ListingCheck

**Stage:** Test
**Mode:** Agent  ·  **Fresh chat:** no
**Run after:** `51`. Idempotency-key and version-guard helpers from `16` and the check and export services exist.
**Attach / @-reference:** `docs/architecture/ARCHITECTURE.md` ("State flow and invariants"), `ADR-002-data.md`, `docs/product/PILOT_SPEC.md` ("State and action rules"), `docs/operations/DEPLOYMENT.md` ("Minimal incident runbook"), `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S5, §S6, §S7), `_state/PROGRESS.md`
**Anchor:** the F3 idempotency tests from `22-feature-F3.md`
**Gate:** DG-05 and DG-09 closed earlier
**Human inputs needed:** none
**Produces:** concurrency and resilience tests and a small deterministic harness. Source changes only through `90-bugfix.md`.

## Role
You are a senior test engineer proving ListingCheck's idempotency and version rules hold under races and failures.

## Context
- Re-running the same listing + limit-set version is idempotent and creates no duplicate results. A new limit version preserves prior export evidence (`PILOT_SPEC.md`).
- Stale versions are rejected with 409. Invalid transitions are rejected. A failed check or export leaves the prior state unchanged and visible for retry (`ARCHITECTURE.md`).
- Export is idempotent by export ID. Unique export ID/number and unique check + keyword + limit version in the database (`ADR-002`).
- Database or storage outage: keep listings unchecked or unexported, preserve retryable state, reconcile export IDs after recovery (`DEPLOYMENT.md` incident runbook).
- Deterministic clock and ID source are injected (`02-STANDARDS.md §S7`). There is no queue, worker or provider.
- Cases: `LC-X-IDEM`, `LC-X-VER`, `LC-X-ST`, `LC-F4-F` (failure retryable).

## Task
Write tests for:
1. Two simultaneous `runCheck` calls for the same listing + limit version: one result set, both callers get the same result, no unique-violation leaks to the user.
2. Two simultaneous `runCheck` calls with different idempotency keys: still one result set.
3. A listing edit racing a check run: the check either sees the old snapshot or the new one, never a mix. The loser gets 409 or re-check required.
4. Two simultaneous `createExport` calls with the same export ID: one batch, one file. With different export IDs for the same reviewed listing: behaviour exactly as DG-09 decided.
5. Simultaneous approval of two limit sets: exactly one stays approved.
6. Limit approval during a check: no check mixes counts from two versions.
7. Replay of the same request after success returns the original response, not a duplicate side effect.
8. Forced failure points: database error mid-transaction in `runCheck` (nothing persisted, state unchanged), storage failure in export (state stays `reviewed`, retryable batch, retry succeeds with the same export ID).
9. Determinism: tests use the injected clock and IDs, run 20 times in a row, no sleeps.
10. Restart: after a simulated process restart, retry of an interrupted export reconciles by export ID.

## Process
1. **Explore (read-only):** read the services, the transaction boundaries and the helpers.
2. **Plan:** reply with at most 6 bullets (races, harness, risks). Ask if the concurrency primitive in use (row lock, serialisable, unique constraint) is unclear. Stop for approval.
3. **Tests first:** write each race using real parallel calls on a real database and barriers instead of sleeps. Run them. A race test that passes only by luck is flaky: run 20 times.
4. **Implement:** none. Failures are defects: stop and use `90-bugfix.md`.
5. **Verify:** format, lint, typecheck, run each new test 20 times, audit.
6. **Self-review the diff:** tests and harness only.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: explicit barriers, named scenarios, one race per test.
- Standards for this stage: `§S6` (idempotency key, version guard, transactions, 409), `§S7` (determinism, no sleeps, flaky means bug), `§S5` (retryable failure, no false success).
- Do not build: a queue, retry workers, distributed locks, new infrastructure.
- Anti-cheating: no hard-coded expected values lifted from the implementation, no snapshot-everything, no `skip`/`only`/`xfail`, no mocking the unit under test, no swallowed exceptions, no deleted tests or reduced assertion counts, no retries that hide flakiness.
- No new dependencies unless `_state/PLAN.md` names them.
- Never edit, skip, delete or loosen an existing test.
- Synthetic data only. Do not change protected files.

## Acceptance (done means)
- [ ] `LC-X-IDEM`: concurrent and replayed runs create no duplicate results
- [ ] `LC-X-VER`: limit approval during a check never mixes versions
- [ ] `LC-X-ST`: stale writes and illegal transitions return 409 under races
- [ ] `LC-F4-F`: export failure is retryable and reconciles by export ID
- [ ] Each new test passes 20 consecutive runs
- [ ] Format, lint, typecheck, tests and audit pass
- [ ] Diff contains only tests and harness
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not add sleeps, retries or source fixes here.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results with run counts, (3) case IDs covered, (4) new dependencies (none), (5) assumptions, (6) open questions, (7) human review focus: the barriers, the failure injection points. List defects found. Propose a Conventional Commit message (`test: add concurrency and idempotency tests`) and PR description with the AI-assistance record.

## Stop and ask if
A race shows a duplicated result or lost update (critical defect), the database isolation level is undecided, or a scenario depends on behaviour DG-05 or DG-09 left unspecified.
