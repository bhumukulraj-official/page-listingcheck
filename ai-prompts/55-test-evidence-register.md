# 55 — Test evidence register · ListingCheck

**Stage:** Test
**Mode:** Agent  ·  **Fresh chat:** no
**Run after:** `50`–`54`, and `56`, `57` if available. Staging evidence rows stay `NOT RUN` until `70` and `71` finish.
**Attach / @-reference:** `docs/engineering/TESTING_STRATEGY.md` ("Release gate / evidence register"), `docs/handover/HANDOVER.md`, `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S7, §S9), `_state/PROGRESS.md`
**Anchor:** the table format in `docs/engineering/TESTING_STRATEGY.md`
**Gate:** LC-05 (acceptance signatory and fixtures) for the reviewer name
**Human inputs needed:** a named reviewer for each row. Staging and restore results come from `70` and `71`.
**Produces:** `docs/engineering/TEST_EVIDENCE.md` (new file, the only docs file touched), updated `_state/PROGRESS.md`.

## Role
You are a QA lead recording honest, reproducible test evidence for ListingCheck.

## Context
- All results in `TESTING_STRATEGY.md` are currently `NOT RUN`. Every case needs fixture, environment, result, timestamp, reviewer and sanitised evidence (`TESTING_STRATEGY.md`).
- Required evidence items: test execution (test ID, fixture ID, environment, result, timestamp, reviewer), counting/matching evidence (listing/limit version, expected versus actual counts and keyword status), export evidence (export ID, format/fields, disclaimer, retry result), handover (accepted limitations, limit-update owner, client signatory).
- Cases: `LC-F1-P/F`, `LC-F2-P/F`, `LC-F3-P/F`, `LC-F4-P/F`, `LC-X-ST`, `LC-X-CNT`, `LC-X-IDEM`, `LC-X-VER`, `LC-X-NOAMZ`, `LC-X-SEC`, `LC-X-LOG`, `LC-X-RET`, `LC-X-OPS` (`_state/PROGRESS.md`).
- Provider mode is "none" for every row: no outside provider exists.
- The release gate accepts no unresolved critical or high security, cross-operator access, counting-integrity or data-loss defect (`TESTING_STRATEGY.md`).
- Evidence contains synthetic data only: no real listings or keywords.

## Task
1. Run the full suite: unit, integration, e2e, negative/security, concurrency, and the accessibility and performance commands from `56` and `57`. Save the raw command output outside the repo's tracked files or in a git-ignored folder if it is large.
2. Create `docs/engineering/TEST_EVIDENCE.md` with the four tables above. One row per case ID with: test file and test name, fixture ID, environment (`local`, `ci`, `staging`), provider mode `none`, result (`PASS`, `FAIL`, `NOT RUN`), ISO timestamp from the real run, reviewer (blank until a human signs), and a short sanitised note.
3. For counting and matching evidence, add rows with expected and actual counts for at least five hand-counted synthetic listings including a boundary, an over-limit, an empty bullet, a multi-byte case and a duplicate keyword.
4. Mark everything not run as `NOT RUN`, including `LC-X-OPS` until `70` and `71`.
5. Update `_state/PROGRESS.md` case statuses to match the register. Never mark `PASS` without a row backed by a recorded run.

## Process
1. **Explore (read-only):** read `TESTING_STRATEGY.md`, `_state/PROGRESS.md`, the test commands in `package.json` and any previous evidence file.
2. **Plan:** reply with at most 6 bullets (commands to run, rows, reviewers needed). Stop for approval.
3. **Tests first:** not applicable. Do not write new tests here.
4. **Implement:** run the commands and write the register from actual output. Do not type results from memory.
5. **Verify:** every case ID in `_state/PROGRESS.md` appears exactly once in the register. Every `PASS` has a timestamp and a command that produced it.
6. **Self-review the diff:** only the evidence file and `_state/PROGRESS.md`.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: tables, short factual notes, no adjectives.
- Standards for this stage: `§S7` (evidence fields, `NOT RUN` for unrun), `§S9` (definition of done), `§S1` (no secrets or listing data in evidence).
- Do not build: tests, features, dashboards, automated reporting services.
- Do not claim a pass for any case not run in this session. Do not claim "compliant" or "secure".
- No new dependencies. Never edit, skip, delete or loosen an existing test.
- Do not change other files under `docs/`, `internal-files/` or protected files.
- If any test fails, record `FAIL` with the failing test name and stop. Do not fix here.

## Acceptance (done means)
- [ ] `docs/engineering/TEST_EVIDENCE.md` exists and covers every case ID
- [ ] Each `PASS` has fixture ID, environment, timestamp and the command used
- [ ] Unrun items are `NOT RUN`
- [ ] Five or more hand-counted counting/matching rows recorded
- [ ] `_state/PROGRESS.md` matches the register
- [ ] Diff contains only the evidence file and progress ledger

## Failure budget
If a command still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Record the result as it is.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs with `PASS`, `FAIL`, `NOT RUN`, (4) new dependencies (none), (5) assumptions, (6) open questions, (7) human review focus: any row marked `PASS` without a human reviewer, fixture realism. Then propose a Conventional Commit message (`docs: record test evidence register`) and PR description with the AI-assistance record.

## Stop and ask if
A case has no test, a test passes only because it was skipped, a reviewer is unnamed, or a result would need real listing data to show.
