# 22 — Feature F3: Keyword presence, check run and review · ListingCheck

**Stage:** Build
**Mode:** Plan then Agent  ·  **Fresh chat:** no
**Run after:** `20`, `21`. Intake, limit sets, counting and `FieldResult` persistence exist.
**Attach / @-reference:** `docs/product/PILOT_SPEC.md` (§2 F3, "State and action rules"), `docs/architecture/ARCHITECTURE.md` ("State flow and invariants"), `ADR-004-matching-export.md`, `docs/engineering/TESTING_STRATEGY.md` (LC-F3, "Counting, matching and version checks"), `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S1, §S6, §S7), `_state/SPEC-LOCK.md`, `_state/PLAN.md`
**Anchor:** the F1 intake module (`20-feature-F1.md`) and the F2 counting module (`21-feature-F2.md`)
**Gate:** LC-02 (matching, locale, duplicates, present/missing semantics), LC-01 (version), DG-05 (re-check and snapshot), DG-06 (`matchedField` plurality, `matchCount`). All answered or approved in `_state/SPEC-LOCK.md`.
**Human inputs needed:** approval of how a keyword matched in several fields is shown
**Produces:** matching module, `KeywordResult` persistence, check-run service (`draft → checked`), review action (`checked → reviewed`), state-machine module, results UI, tests.

## Role
You are a senior engineer building literal keyword matching and the check-run state machine for ListingCheck.

## Context
- Worker computes, operator reviews. Input: title/bullets and the keyword list under the LC-02 rule. Output: per keyword present/missing, matched field and count (`PILOT_SPEC.md` F3).
- Matching is literal and case-insensitive. No stemming, synonyms or translation. Missing means "keyword not found", not a ranking prediction (`ADR-004`).
- Empty state: no keywords shows a true empty result and a configuration action. Error state: invalid keyword or matching input leaves the check incomplete and retryable, and no result is fabricated.
- Permission failure: worker cannot edit keywords. Anonymous and cross-operator results are denied.
- State machine `draft → checked → reviewed → exported`: valid input and limit set give `draft → checked`. Invalid input stays `draft` with field errors. Operator marks review complete `checked → reviewed`. Editing listing, keywords or limit version requires re-check and keeps prior results. A failed check leaves the prior state unchanged and visible (`ARCHITECTURE.md`).
- Re-running the same listing + limit version is idempotent: no duplicate results. Unique check + keyword + limit version (`ADR-002`).
- Cases: `LC-F3-P`, `LC-F3-F`, `LC-X-ST`, `LC-X-CNT` (matching part), `LC-X-IDEM`, `LC-X-VER`.

## Task
1. Pure `normalizeKeyword`, `matchKeyword(keyword, fields, rule)` returning `present` or `missing`, the matched fields and the occurrence count per DG-06. Locale-aware case folding from `KEYWORD_LOCALE`. Duplicate keywords merge per `KEYWORD_DUPLICATE_RULE`.
2. A pure state machine `transition(state, event)` with only the four legal transitions plus the edit-returns-to-draft rule, and an illegal-transition error mapped to 409. Property-based tests where the stack supports them.
3. `runCheck(operator, listingId, expectedVersion, idempotencyKey)`: in one transaction, verify scope and version, read the approved limit set (blocker if none), compute `FieldResult` via F2 and `KeywordResult` via matching, persist results, set `checked`. Same listing + limit version returns the existing results unchanged.
4. `markReviewed` (`checked → reviewed`), operator only, version-guarded, audited.
5. UI: results table with per keyword text status ("Present", "Keyword not found"), matched field names, count, a re-check required banner when listing or limit version changed, a review button, empty and error states.
6. Audit entries for check run, review and denied attempts.

## Process
1. **Explore (read-only):** read the attached docs and the F1 and F2 modules. Find the closest code to imitate. Do not edit yet.
2. **Plan:** reply with at most 6 bullets (functions, state table, files, tests, risks). Ask on any open gate. Pick the most conservative reading where the docs are silent and say so.
3. **Tests first:** write failing tests with case IDs. Matching: case-insensitive hit, phrase hit, no stemming (`running` does not match `run`), no synonym, locale-specific case (Turkish dotted I, if the approved locale needs it), duplicate keywords merged, same keyword in two fields. State: every legal and every illegal transition (including `exported → checked` directly and `draft → reviewed`), edit after `checked` returns to `draft` and keeps old results. Idempotency: two calls with the same inputs produce one result set. Failure: invalid keyword input is retryable and writes nothing. Permissions: worker cannot edit keywords, anonymous and operator B denied. Missing label wording is exactly "keyword not found". Show the right failures.
4. **Implement:** the smallest change that passes.
5. **Verify:** format, lint, typecheck, unit and integration tests, audit.
6. **Self-review the diff:** list every file not in *Produces*.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: pure matching and transition functions, thin handlers, copy F1's structure.
- Standards for this stage: `§S1` (server-side checks on every mutation, no keyword text in logs), `§S6` (transaction, idempotency key, version guard, unique constraint, 409), `§S7` (every legal and illegal transition tested, deterministic clock and IDs).
- Do not build: stemming, lemmatisation, synonyms, translation, fuzzy match, search-volume or ranking data, keyword suggestions, a competitor view, a scoring that predicts ranking.
- No new dependency unless `_state/PLAN.md` names it. A property-testing library needs the full verification report.
- Never edit, skip, delete or loosen an existing test.
- No result text may say "optimised", "will rank", "SEO score" or "Amazon approved".
- Do not change protected files.
- Keyword and listing text never appear in logs, URLs or audit entries.

## Acceptance (done means)
- [ ] `LC-F3-P`: each keyword shows present or missing, matched field and count under the literal rule
- [ ] `LC-F3-F`: no stemming, synonym, translation or ranking claim. Invalid input is retryable. Missing is labelled "keyword not found". Worker cannot edit keywords. Cross-operator results denied
- [ ] `LC-X-ST`: every legal and illegal transition covered
- [ ] `LC-X-IDEM`: same listing + limit version creates no duplicates
- [ ] `LC-X-VER`: limit or listing change requires re-check and keeps prior results
- [ ] `LC-X-CNT`: matching boundaries covered
- [ ] Format, lint, typecheck, tests and audit pass
- [ ] Diff contains only this stage's work
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not keep looping, weaken a test, widen scope or add a workaround.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs covered, (4) new dependencies (none unless approved), (5) assumptions, (6) open questions, (7) human review focus: the state machine, the transaction in `runCheck`, matching rules, the wording on screen. Then propose a Conventional Commit message (`feat(check): add keyword matching, check run and review`) and PR description with the AI-assistance record.

## Stop and ask if
LC-02 or DG-05 or DG-06 are unanswered and unapproved, the docs conflict on which state an edit returns to, or the owner asks for fuzzy or semantic matching (change request, `91`).
