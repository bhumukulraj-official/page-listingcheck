# 50 — Unit test gap pass · ListingCheck

**Stage:** Test
**Mode:** Agent  ·  **Fresh chat:** no
**Run after:** `20`–`23`, `33`, `38`, `39`. Unit test runner and coverage report work.
**Attach / @-reference:** `docs/engineering/TESTING_STRATEGY.md`, `docs/product/PILOT_SPEC.md` ("State and action rules"), `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S7), `_state/SPEC-LOCK.md`, `_state/PROGRESS.md`
**Anchor:** the unit tests written in `20-feature-F1.md`
**Gate:** LC-05 for representative fixtures (use synthetic ones until supplied). LC-01, LC-02, LC-04 already closed by earlier prompts.
**Human inputs needed:** hand-counted expected values for the Unicode fixtures, reviewed by a human
**Produces:** new unit tests and test helpers only. No source changes except fixing a bug proven by a new failing test (then stop and use `90-bugfix.md`).

## Role
You are a senior test engineer finding untested domain logic in ListingCheck and covering it with honest unit tests.

## Context
- Pure domain code to cover: validators (title, five bullets, keywords, ASIN label), `countField` and `evaluateField`, `matchKeyword` and `normalizeKeyword`, the state machine (`draft → checked → reviewed → exported`), `buildChecklist`, `escapeSpreadsheetCell`, retention date maths.
- `TESTING_STRATEGY.md` "Counting, matching and version checks": character/byte/locale boundaries, exactly-at-limit, over-limit, empty bullets, punctuation, duplicate keywords.
- State rules: edit after check requires re-check and keeps prior results. Illegal transitions are rejected (`ARCHITECTURE.md` "State flow and invariants").
- Formula-escaping applies to every user-text cell (`LC-F4-F`).
- Cases to prove at unit level: `LC-F1-P/F` validators, `LC-F2-P/F` counting, `LC-F3-P/F` matching, `LC-F4-P/F` builder and escaper, `LC-X-ST`, `LC-X-CNT`, `LC-X-RET`.
- Counting must not use `String.length`. Unicode fixtures (emoji, ZWJ sequences, combining marks, Devanagari, Turkish dotted I, multi-byte punctuation) are explicit and named.

## Task
1. Run the coverage report. Make a list of untested branches in the modules above. Do not chase a percentage. Chase untested logic.
2. Add unit tests for each gap: every legal and illegal state transition; validator boundaries (0, 1, limit-1, limit, limit+1) for title, each bullet and keywords; counting under each approved `countingRule`; matching rules (case, phrase, duplicates, no stemming, no synonym, locale case); escaper over a list of hostile inputs including leading whitespace before `=`; date maths for retention.
3. Add property-based tests for the state machine and for "count never changes when the same text is passed twice" if the runner supports it.
4. Record the final coverage numbers and remaining uncovered branches in the report.

## Process
1. **Explore (read-only):** run the coverage report and read the modules and existing tests. Note style.
2. **Plan:** reply with at most 6 bullets (gaps found, tests to add, risks). Ask if hand-counted values are missing. Stop for approval.
3. **Tests first:** write each new test with expected values worked out by hand from the docs, in a comment or table next to the fixture. Run it. A test that passes immediately must be inspected: either it covers a real existing behaviour or it is vacuous. Show which.
4. **Implement:** only if a new test exposes a bug, stop and report it. Do not fix inside this stage.
5. **Verify:** format, lint, typecheck, unit tests, coverage, audit.
6. **Self-review the diff:** only test files and helpers changed.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: behaviour names with case IDs, arrange–act–assert, small fixture builders, one idea per test.
- Standards for this stage: `§S7` (pyramid, determinism, injected clock and IDs, state-machine coverage, coverage as a finder), `§S2` (test integrity, invisible characters allowed only in named fixtures listed in the CI allow-list).
- Do not build: new features, new mocks of the unit under test.
- Anti-cheating: no expected values copied from running the implementation, no snapshot-everything, no `skip`/`only`/`xfail`, no mocking the unit under test, no swallowed exceptions to get green, no deleted tests or reduced assertion counts. Assert behaviour, not implementation details. Failure messages must be readable.
- No new dependency except a property-testing library if `_state/PLAN.md` names it.
- Never edit, skip, delete or loosen an existing test.
- Do not change protected files.

## Acceptance (done means)
- [ ] Every legal and illegal state transition has a unit test (`LC-X-ST`)
- [ ] Boundary tests for counting and matching pass (`LC-X-CNT`)
- [ ] Escaper tests pass for each hostile input (`LC-X-RET`)
- [ ] Validators covered for `LC-F1-P/F`. Builder covered for `LC-F4-P/F`
- [ ] Format, lint, typecheck, unit tests, coverage and audit run, with numbers in the report
- [ ] Diff contains only tests and helpers
- [ ] `_state/PROGRESS.md` updated with case status `NOT RUN` until `55` records evidence

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not keep looping, weaken a test or change source code.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, including coverage, (3) case IDs covered, (4) new dependencies (none unless approved), (5) assumptions, (6) open questions, (7) human review focus: hand-counted expectations, any vacuous test found. Then propose a Conventional Commit message (`test: add unit tests for counting, matching and states`) and PR description with the AI-assistance record.

## Stop and ask if
A new test reveals a defect (open `90`), expected values cannot be derived from the docs, or covering a branch would need exposing internals only for tests.
