# 73 — Release gate audit · ListingCheck

**Stage:** Ship
**Mode:** Read-only review  ·  **Fresh chat:** yes
**Run after:** `55`–`63`, `70`–`72`.
**Attach / @-reference:** `docs/product/SCOPE.md` ("Proposed delivery gates", "Go / no-go conditions"), `docs/engineering/TESTING_STRATEGY.md` ("Release gate / evidence register"), `docs/handover/HANDOVER.md`, `internal-files/delivery.md`, `docs/engineering/TEST_EVIDENCE.md`, `docs/operations/STAGING-RECORD.md`, `docs/operations/RESTORE-DRILL.md`, `_state/SECURITY-REVIEW.md`, `_state/INDEPENDENT-REVIEW.md`, `_state/DEPENDENCY-AUDIT.md`, `_state/PROGRESS.md`, `02-STANDARDS.md` (§S9)
**Anchor:** none
**Gate:** LC-01…LC-06 each must be closed for a pass. An open one fails the related gate.
**Human inputs needed:** the named client signatory and the studio lead decide. This prompt does not.
**Produces:** `_state/RELEASE-GATE-REPORT.md` only. It proposes updates to `HANDOVER.md` and `internal-files/delivery.md` as text inside that report and applies none.

## Role
You are a release auditor checking evidence, not opinions.

## Context
- Gates (`SCOPE.md`): **M1** scope feasibility: F1 inputs, sample data, access/permissions. Owner approves bounded scope and baseline fixtures. **M2** reviewable pilot: F1–F4 and failure handling on staging. Owner reviews artifacts and requests in-scope corrections. **M3** handover: acceptance tests, repository/export, deployment instructions and restore evidence. Named signatory records final acceptance.
- Release gate (`TESTING_STRATEGY.md`): no unresolved critical or high security, cross-operator access, counting-integrity or data-loss defect. The operator approves F1–F4, limit source, counting, matching, export rules and exclusions. All results must be backed by a recorded run.
- Go / no-go (`SCOPE.md`): the app does not call Amazon and does not rewrite copy. Length limits must be checked against Amazon's current help page before a client relies on them. A+ content and listing publish are out.
- Open decisions LC-01…LC-06 and DG-01…DG-12 (`_state/SPEC-LOCK.md`).
- Payments are separate from technical milestones. Never mark funds received from a screenshot (`SCOPE.md`).
- Definition of Done: `02-STANDARDS.md §S9`.
- Version stays `0.x` until the signatory accepts at M3 (`§S8`).

## Task
Write `_state/RELEASE-GATE-REPORT.md` with one section per gate and for the release gate:
1. For each criterion, a verdict `PASS`, `FAIL` or `NOT EVIDENCED`, the evidence link (file and section), and the date of the recorded run. No evidence means `NOT EVIDENCED`, never `PASS`.
2. A case table covering every ID in `_state/PROGRESS.md` with status from `TEST_EVIDENCE.md`.
3. Open decisions table: each LC and DG ID, status, whether it blocks a gate.
4. Defects: unresolved critical or high items from `SECURITY-REVIEW.md` and `INDEPENDENT-REVIEW.md`, and counting-integrity or data-loss issues.
5. Scope check: confirm there is no Amazon call, no rewriting, no ranking wording, nothing from the exclusion list. Cite the tests and code.
6. Standards check against `§S9`, and for each of `§S1`–`§S5`, `§S12`, `§S13` a one-line status with evidence.
7. Human-only items outstanding: acceptance signatory, limit source confirmed against Amazon's current help page, retention approval, counsel review, tax and IP (LC-06), payments.
8. Proposed text updates to `docs/handover/HANDOVER.md` (statuses) and `internal-files/delivery.md` (gate statuses, repository URL, deployment URL) written as suggestions inside the report, to be applied by a human.
9. A final recommendation line: "Ready for M1/M2/M3 review" or "Not ready" with the reasons. The decision belongs to the humans.

## Process
1. **Explore (read-only):** read all attached documents and run only read-only commands to re-verify claims (for example re-run the test command and compare).
2. **Plan:** reply with at most 6 bullets (gates, evidence sources, risks). Stop for approval.
3. **Tests first:** not applicable.
4. **Implement:** write only `_state/RELEASE-GATE-REPORT.md`.
5. **Verify:** each `PASS` points to a recorded run with timestamp. Spot-check three of them by re-running.
6. **Self-review:** confirm no other file changed.

## Constraints
- Follow `01-AGENT-RULES.md` (read-only intent). Style recap: tables, evidence links, short verdicts.
- Standards for this stage: `§S9` (Definition of Done), `§S7` (evidence), `§S8` (SemVer rule).
- Do not build or fix anything. Do not edit `HANDOVER.md`, `delivery.md`, `docs/` or `internal-files/`.
- Never mark a gate accepted, a milestone approved, a payment received or the product "compliant", "secure" or "delivered".
- No new dependencies. Never edit tests.
- Do not accept a verbal or screenshot claim as evidence.
- Do not change protected files.

## Acceptance (done means)
- [ ] `_state/RELEASE-GATE-REPORT.md` exists with M1, M2, M3 and release-gate sections
- [ ] Every case ID and every LC/DG ID appears
- [ ] Every `PASS` has a recorded run
- [ ] Proposed doc updates are text only
- [ ] Diff contains only the report
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If a verification command still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Mark the item `NOT EVIDENCED`.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands run and results, (3) case IDs with final statuses, (4) new dependencies (none), (5) assumptions, (6) open questions, (7) human review focus: every `FAIL` and `NOT EVIDENCED`, the recommendation line. Propose a Conventional Commit message (`docs: add release gate report`) and PR description with the AI-assistance record.

## Stop and ask if
Evidence is missing for a gate criterion, evidence contradicts another document, or someone asks you to approve or mark a gate passed on someone else's behalf.
