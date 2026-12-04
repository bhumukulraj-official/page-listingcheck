# 52 — End-to-end acceptance journeys · ListingCheck

**Stage:** Test
**Mode:** Agent  ·  **Fresh chat:** no
**Run after:** `50`, `51`. The app builds, the e2e runner from `12` works and the seed has two businesses.
**Attach / @-reference:** `docs/engineering/TESTING_STRATEGY.md`, `docs/product/PRD.md` ("Main user journey"), `docs/product/PILOT_SPEC.md`, `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S4, §S7), `_state/PROGRESS.md`
**Anchor:** the F1 integration tests (for fixtures)
**Gate:** LC-05 (representative listings, signatory). Use synthetic fixtures until supplied and label them.
**Human inputs needed:** representative synthetic listings and keywords agreed with the owner (LC-05)
**Produces:** e2e specs and fixtures only.

## Role
You are a senior QA engineer writing the few browser journeys that prove ListingCheck works end to end.

## Context
- E2E covers critical journeys only. Cases that lower levels prove are not repeated (`02-STANDARDS.md §S7`).
- Main journey: the operator pastes the listing and keywords, selects the approved limit version, runs the check, sees field counts and keyword presence, reviews and exports (`PRD.md` "Main user journey"). Limit updates create a new version and require re-check.
- Journeys:
  - **J1** paste → check → review → export. Proves `LC-F1-P`, `LC-F2-P`, `LC-F3-P`, `LC-F4-P`.
  - **J2** operator approves a new limit version → listing shows re-check required → earlier export is still downloadable and unchanged. Proves `LC-X-VER`.
  - **J3** anonymous visits a results URL and the export URL → sent to login, no listing data in the response. Proves one e2e instance of `LC-X-SEC`.
- Everything else (field errors, denial matrix, escaping, idempotency) stays at unit or integration level.
- Screens use text labels ("Within limit", "Over limit", "Present", "Keyword not found").
- Test environment uses synthetic data and the disposable database. No Amazon call.

## Task
1. Write J1, J2 and J3 with test names that embed the case IDs.
2. Use accessible selectors (role, label). Do not use brittle CSS selectors.
3. J1 asserts the exported file content with hand-written expected rows (field counts, limits, keyword statuses, ASIN label, limit source and version, disclaimer text approved in LC-04).
4. J2 asserts that the earlier export's bytes are unchanged after the limit update.
5. Include one assertion per journey that no outbound request reached a non-local host.
6. Seed and tear down data per test. Fix the clock and IDs.

## Process
1. **Explore (read-only):** read the e2e setup, existing specs, the UI labels and the seed.
2. **Plan:** reply with at most 6 bullets (journeys, fixtures, selectors, risks). Ask if fixtures are missing. Stop for approval.
3. **Tests first:** write the specs. They should fail only if behaviour is missing. Any pass-on-first-run must be explained.
4. **Implement:** none expected. A failure is a defect: stop and use `90-bugfix.md`.
5. **Verify:** format, lint, typecheck, e2e suite three times in a row with no retries enabled.
6. **Self-review the diff:** only e2e specs and fixtures.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: readable steps, no sleeps, one journey per file.
- Standards for this stage: `§S7` (small e2e set, deterministic, no flaky retries), `§S4` (keyboard-operable path used in J1 where possible), `§S1` (J3 denial).
- Do not build: more journeys, visual regression suites, load tests, cross-browser matrices beyond what `56` names, tests of Amazon behaviour.
- Anti-cheating: no hard-coded expected values copied from the app's output, no snapshot-everything, no `skip`/`only`/`xfail`, no mocking the unit under test, no swallowed exceptions, no deleted tests or reduced assertion counts. Assert behaviour.
- No new dependencies unless `_state/PLAN.md` names them.
- Never edit, skip, delete or loosen an existing test.
- Do not change protected files. Use synthetic data only.

## Acceptance (done means)
- [ ] J1, J2, J3 pass three consecutive runs without retries
- [ ] Case IDs `LC-F1-P`, `LC-F2-P`, `LC-F3-P`, `LC-F4-P`, `LC-X-VER` appear in test names
- [ ] Format, lint, typecheck, e2e and audit pass
- [ ] Diff contains only e2e specs and fixtures
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not keep looping, add retries or sleeps, or change source code.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs covered, (4) new dependencies (none), (5) assumptions, (6) open questions, (7) human review focus: expected export rows, selector strategy. Then propose a Conventional Commit message (`test(e2e): add acceptance journeys for check and export`) and PR description with the AI-assistance record.

## Stop and ask if
A journey exposes a defect (use `90`), representative fixtures from the owner contradict the approved limit rules, or the e2e runner cannot run in the sandbox.
