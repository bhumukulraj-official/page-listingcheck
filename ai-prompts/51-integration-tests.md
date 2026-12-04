# 51 — Integration tests · ListingCheck

**Stage:** Test
**Mode:** Agent  ·  **Fresh chat:** no
**Run after:** `50`. Integration test setup with a disposable PostgreSQL exists from `12`.
**Attach / @-reference:** `docs/engineering/TESTING_STRATEGY.md`, `docs/architecture/ARCHITECTURE.md`, `ADR-002-data.md`, `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S6, §S7), `_state/SPEC-LOCK.md`, `_state/PROGRESS.md`
**Anchor:** the integration tests written in `20-feature-F1.md`
**Gate:** none beyond earlier prompts
**Human inputs needed:** none
**Produces:** integration tests and fixtures only.

## Role
You are a senior test engineer proving that ListingCheck's services, route handlers and PostgreSQL work together.

## Context
- There is no outside provider. The only boundaries to fake are the clock, ID source and the network guard (`02-STANDARDS.md §S7`).
- Real PostgreSQL in a container or isolated schema, migrations applied for real, constraints active (`ADR-002`).
- Flow under test: create listing → read approved limit set → run check → mark reviewed → export. State `draft → checked → reviewed → exported`.
- DB-level rules: unique `KeywordResult` per check + keyword + limit version, unique export ID/number, five bullet slots, `businessId` scope.
- Every service call takes the operator context. Seeded businesses A and B exist.
- Audit entries exist for limit changes, checks, exports and denied attempts. They contain no listing text.
- No Amazon request may occur. The network guard fails the run if one does.
- Cases: `LC-F1`…`LC-F4` (P and F), `LC-X-ST`, `LC-X-IDEM`, `LC-X-VER`, `LC-X-NOAMZ`, `LC-X-SEC`, `LC-X-LOG`.

## Task
Write integration tests for:
1. **Happy path service chain** (`LC-F1-P`, `LC-F2-P`, `LC-F3-P`, `LC-F4-P`) with hand-written expected values from a small synthetic listing.
2. **Failure paths** (`LC-F1-F` … `LC-F4-F`): overlong input leaves a draft with field errors and no stored truncation; no approved limit set gives a configuration blocker and no results; invalid keyword input is retryable and writes nothing; forced export failure leaves `reviewed` and a retryable batch.
3. **Version behaviour** (`LC-X-VER`): approve a new limit set, observe re-check required, prior results and exports unchanged.
4. **Idempotency** (`LC-X-IDEM`): same listing + limit version run twice yields one result set.
5. **DB constraint enforcement through the service layer**: duplicate export ID, stale version returning 409, illegal transition returning 409.
6. **Network guard** (`LC-X-NOAMZ`): a test that runs the whole chain and asserts zero outbound requests, plus one that deliberately attempts a request and proves the guard fails it.
7. **Log and audit hygiene** (`LC-X-LOG`): capture log output and audit rows for the whole chain and assert a unique marker string from the synthetic listing appears nowhere.
8. **Route handlers**: exercise real handlers with real sessions for at least one read and one mutation per feature, including CSRF rejection and the error envelope shape.

## Process
1. **Explore (read-only):** read the existing integration tests, fixtures, DB setup and handlers.
2. **Plan:** reply with at most 6 bullets (scenarios, fixtures, isolation approach, risks). Ask if anything is blocked. Stop for approval.
3. **Tests first:** write the tests with case IDs in their names. Run them. For any that pass immediately, state why they are not vacuous.
4. **Implement:** none expected. A failing test means a bug: stop and use `90-bugfix.md`.
5. **Verify:** format, lint, typecheck, integration tests, audit. Run the suite twice in a different order to prove independence.
6. **Self-review the diff:** only tests and fixtures changed.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: small fixture builders, each test creates its own data, no shared mutable state, no sleeps.
- Standards for this stage: `§S7` (real database, fakes only at boundaries, determinism, order independence), `§S6` (constraints reachable through the service layer, 409 on stale), `§S1` (no listing data in logs).
- Do not build: a fake Amazon server (none exists in scope), a mock of the domain modules, a second test database engine.
- Anti-cheating: no hard-coded expected values taken from the implementation, no snapshot-everything, no `skip`/`only`/`xfail`, no mocking the unit under test, no swallowed exceptions, no deleted tests or reduced assertion counts. Assert behaviour. Failure messages readable.
- No new dependencies unless `_state/PLAN.md` names them.
- Never edit, skip, delete or loosen an existing test.
- Synthetic data only. Do not change protected files.

## Acceptance (done means)
- [ ] Happy path and each failure path above pass, named with case IDs
- [ ] `LC-X-VER`, `LC-X-IDEM`, `LC-X-NOAMZ`, `LC-X-LOG` have passing tests
- [ ] Suite passes twice in different orders against a fresh database
- [ ] Format, lint, typecheck, integration tests and audit pass
- [ ] Diff contains only tests and fixtures
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not keep looping, weaken a test or change source code.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs covered, (4) new dependencies (none), (5) assumptions, (6) open questions, (7) human review focus: the log-hygiene test, the network-guard test, fixtures. Then propose a Conventional Commit message (`test: add integration tests for check and export flow`) and PR description with the AI-assistance record.

## Stop and ask if
A test exposes a defect (use `90`), a case cannot be proven without changing production code, or the disposable database cannot be created in the current environment.
