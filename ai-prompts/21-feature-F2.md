# 21 — Feature F2: Apply stored character limits · ListingCheck

**Stage:** Build
**Mode:** Plan then Agent  ·  **Fresh chat:** no
**Run after:** `20` merged and reviewed. F1 module exists and is the golden example.
**Attach / @-reference:** `docs/product/PILOT_SPEC.md` (§2 F2, "State and action rules"), `docs/architecture/adr/ADR-002-data.md`, `ADR-004-matching-export.md`, `docs/engineering/TESTING_STRATEGY.md` (LC-F2, "Counting, matching and version checks"), `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S1, §S2, §S6), `_state/SPEC-LOCK.md`, `_state/PLAN.md`
**Anchor:** the F1 intake module from `20-feature-F1.md` (validators, domain functions, handlers, tests)
**Gate:** LC-01 (authoritative source, counting rule, version, update owner), DG-02 (where limits live). Both answered or approved in `_state/SPEC-LOCK.md`.
**Human inputs needed:** the owner's limit source and values, or approval to use clearly synthetic values only until M1. Never use Amazon limits from model memory.
**Produces:** limit-set module (create new version, approve, read), counting module, `FieldResult` persistence, limit-set screen, results panel, tests.

## Role
You are a senior engineer building deterministic, versioned character counting for ListingCheck.

## Context
- Actors: operator approves limits. Worker/service counts. Input: title/bullets and the stored limit set with source, version and effective date. Output: per-field count, limit and pass/over-limit status (`PILOT_SPEC.md` F2).
- Only the approved limit version is used. Source and version are shown with results.
- Empty state: no approved limit set shows a configuration blocker and no result.
- Error state: missing or invalid limit leaves the check incomplete and shows a retryable configuration error.
- Permission failure: worker/anonymous cannot change limits. Cross-operator limit sets are denied.
- Limit updates create a new version and require re-check. Prior exports stay intact (`ARCHITECTURE.md` "State flow and invariants", `LC-X-VER`).
- The stored limits are a client-approved snapshot, not a live Amazon feed (`ADR-001`, `SCOPE.md` "Go / no-go"). Limits must be re-checked against Amazon's current help page by the owner before the client relies on them.
- Counting rule is a property of the limit set (`LimitSet.countingRule`). Edge cases required by `TESTING_STRATEGY.md`: exactly-at-limit, over-limit, empty bullets, punctuation, multi-byte and locale characters.
- Cases: `LC-F2-P`, `LC-F2-F`, `LC-X-CNT`, `LC-X-VER` (the limit-version part).

## Task
1. Pure `countField(text, countingRule)` and `evaluateField(count, limit)` functions. Counting follows the approved rule. Use Unicode-aware counting (after the normalisation form the owner approved). Never rely on `String.length`.
2. `evaluateFields(listing, limitSet)` returning one result per field: title and each bullet, with count, limit and `pass` or `over` (and by how much).
3. Limit-set service: create a new version from an existing one (never edit an approved one in place), approve (sets `approvedBy`, only one approved at a time), read the approved set. Each mutation is operator-scoped, version-guarded and audited.
4. Persist `FieldResult` rows for a check run through the structure approved in DG-05. Do not change listing status here: the check run is composed in `22`.
5. UI: limit-set screen (source, version, effective date, rules, status, approve button), a results panel showing count, limit, status text and the source/version line, the configuration blocker empty state, a retryable error.
6. Audit entries for limit-set creation and approval.

## Process
1. **Explore (read-only):** read the attached docs, the F1 module and the schema. Find the closest code to imitate. Do not edit yet.
2. **Plan:** reply with at most 6 bullets (functions, files, tests, risks). Ask on any open gate. If a counting detail is unspecified, pick the most conservative reading and say so.
3. **Tests first:** write failing tests with case IDs: field exactly at limit passes, one over fails, empty bullet counts zero, emoji and combining marks counted per the approved rule, a multi-byte string counted under `utf8_bytes`, missing approved set returns a configuration blocker and no results, invalid rule value returns a retryable error, worker/service cannot create or approve a limit set, anonymous and operator B cannot read or change it, a new version leaves the old version and its results unchanged, approving a second set demotes the first. Show the right failures.
4. **Implement:** the smallest change that passes.
5. **Verify:** format, lint, typecheck, unit and integration tests, audit.
6. **Self-review the diff:** list every file not in *Produces*.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: pure counting functions, one module per concern, copy F1's structure and test layout.
- Standards for this stage: `§S1` (limit changes server-side authorised and audited), `§S2` (hidden Unicode in fixtures must be named and listed in the CI allow-list), `§S6` (new limit version never overwrites, unique `(businessId, version)`).
- Do not build: any fetch of `LIMIT_SOURCE_URL` or Amazon help pages, automatic limit updates, scraping, Amazon-rule feeds, per-marketplace rule engines beyond what the approved limit set holds, copy suggestions.
- No new dependency unless `_state/PLAN.md` names it. A Unicode segmentation package needs the full verification report.
- Never edit, skip, delete or loosen an existing test. No snapshot-everything.
- Show the limit source and version next to every result. Never write "compliant", "approved" or "passes Amazon rules". Use "within limit" and "over limit".
- Do not change protected files. Limits used in tests are synthetic and labelled as such in the fixture name.

## Acceptance (done means)
- [ ] `LC-F2-P`: each field shows expected count, limit and pass/over status with source and version
- [ ] `LC-F2-F`: missing or invalid limit set leaves the check incomplete with a retryable error. No live Amazon rule is implied. Worker, anonymous and cross-operator access are denied
- [ ] `LC-X-CNT`: boundary tests pass at unit level
- [ ] `LC-X-VER` (limit part): a new version preserves earlier results and flags re-check
- [ ] Format, lint, typecheck, tests and audit pass
- [ ] Standards checks pass: `§S1` denial tests, audit entries asserted
- [ ] Diff contains only this stage's work
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not keep looping, weaken a test, widen scope or add a workaround.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs covered, (4) new dependencies (none unless approved), (5) assumptions, (6) open questions, (7) human review focus: the counting function, the approval flow, the fixtures with hand-counted expected values. Then propose a Conventional Commit message (`feat(limits): add versioned limit sets and field counting`) and PR description with the AI-assistance record.

## Stop and ask if
LC-01 is unanswered and unapproved, expected counts in tests would have to be copied from the implementation instead of hand-counted, the owner wants live Amazon limits, or limits are meant to be constants in code (DG-02 is unresolved).
