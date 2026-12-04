# 20 — Feature F1: Paste title, five bullets and keywords · ListingCheck

**Stage:** Build
**Mode:** Plan then Agent  ·  **Fresh chat:** no
**Run after:** `12`–`16`. Schema, auth, error envelope, validation helpers, clock/ID source and the denial-test helper exist. A seeded approved synthetic limit set exists.
**Attach / @-reference:** `docs/product/PILOT_SPEC.md` (§2 F1, "State and action rules"), `docs/product/PRD.md`, `docs/engineering/TESTING_STRATEGY.md` (LC-F1), `docs/architecture/ARCHITECTURE.md`, `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S1, §S4, §S6), `_state/SPEC-LOCK.md`, `_state/PLAN.md`
**Anchor:** none yet. This stage creates the golden example.
**Gate:** LC-01 (count rule and per-field limits used for input bounds), LC-02 (keyword normalisation and duplicates), LC-03 (ASIN label format). DG-05 (draft edit semantics), DG-07 (keyword count and length limits). Each answered or approved in `_state/SPEC-LOCK.md`.
**Human inputs needed:** representative synthetic listings (LC-05) if available. Otherwise use obviously synthetic ones.
**Produces:** listing intake domain module, validators, repository, route handler or server action, a paste form and an empty state, unit and integration tests. No protected files.

## Role
You are a senior engineer on ListingCheck building the first feature end to end. Your result becomes the golden example, so keep it clean, idiomatic and typical of how this codebase should look.

## Context
- Actor: operator. Input: title, exactly five bullet fields, keyword list, optional ASIN label. Output: a `ListingCheck` draft with source text, keyword list and limit-set version (`PILOT_SPEC.md` F1).
- Validation: title, bullet and keyword length and count limits, five bullet slots, ASIN label format. No Amazon call (`PILOT_SPEC.md` F1).
- Empty state: no listing shows paste fields and no check or export action.
- Error state: overlong input or an invalid ASIN label leaves the draft unvalidated, shows field errors and never truncates silently.
- Permission failure: worker/anonymous cannot create or edit. Another operator's listing cannot be read.
- ASIN is a label only. No lookup, ever (`SCOPE.md` F1).
- Status after save is `draft`. Editing a listing that is `checked` or later requires re-check and preserves prior results (`PILOT_SPEC.md` "State and action rules", DG-05).
- Cases: `LC-F1-P`, `LC-F1-F`.

## Task
Build, with the module name and paths from `_state/PLAN.md`:
1. Pure validation functions: title, each of five bullets (an empty bullet is allowed only if SPEC-LOCK says so), keyword list (trim, normalise per LC-02, reject over-count and over-length), ASIN label (optional, pattern from `ASIN_LABEL_PATTERN`). Each returns field-level errors with a stable code. None truncates.
2. `createListing` and `updateListing` domain functions taking the operator context and a `limitSetVersion`. Edits use a version guard. The result is a `draft`, or a new draft run if the listing was already checked (DG-05).
3. A read function for the operator's listings with a hard page limit.
4. The UI: paste form with labelled fields, five labelled bullet slots, keyword textarea, optional ASIN label, per-field error messages, a live character count shown for guidance only, an empty state, loading and error states. Details in `38-ui-states-and-a11y.md` come later. Do the minimum here and keep it accessible.
5. Audit entries for create and update with IDs only.

## Process
1. **Explore (read-only):** read the attached docs, the schema, the auth helpers and error envelope. Find the closest existing code to imitate. Do not edit yet.
2. **Plan:** reply with at most 6 bullets (functions, files, tests, risks). Ask on any open gate. If the docs leave a choice open, pick the most conservative reading and say so.
3. **Tests first:** write failing tests with names that embed `LC-F1-P` or `LC-F1-F`: valid save; 6th bullet slot absent; missing bullet slot rejected; title one character over limit rejected, exactly at limit accepted; keyword list over count rejected; invalid ASIN label rejected; nothing truncated; anonymous, worker/service and operator B denied (use the denial helper); edit on a `checked` listing returns it to `draft` and keeps prior results. Run them and show the right failure.
4. **Implement:** the smallest change that passes. Keep framework glue thin and logic in plain functions.
5. **Verify:** format, lint, typecheck, unit and integration tests, audit. Fix until green.
6. **Self-review the diff:** remove anything the task did not need. List every file changed that is not in *Produces*.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: domain names (`listing`, `bullets`, `asinLabel`), small pure validators, thin handlers, comment only the why with a case ID.
- Standards for this stage: `§S1` (allow-list validation, scoped queries, no listing text in logs), `§S4` (labels on all fields, error text names field and fix, no colour-only signal), `§S6` (version guard, 409 on stale, hard page limit).
- Do not build: Amazon lookup, ASIN validation against Amazon, copy rewriting or suggestions, bulk import, file upload, multiple listings per check, draft sharing.
- No new dependencies unless `_state/PLAN.md` names them.
- Never edit, skip, delete or loosen an existing test.
- Treat pasted text as untrusted: render it as text only, never as HTML.
- Do not change protected files. Listing text must not appear in logs, URLs or audit entries.
- Unicode fixtures (emoji, combining marks) are explicit and named. Do not use `String.length` as the count rule: use the rule approved in LC-01.

## Acceptance (done means)
- [ ] `LC-F1-P`: operator saves title, five bullets, keywords and a valid optional ASIN label with a limit-set version
- [ ] `LC-F1-F`: overlong input, missing bullet slot and invalid ASIN label keep the draft unvalidated with field errors and no truncation. Worker, anonymous and cross-operator access are denied
- [ ] Tests added at unit (validators), integration (service + DB + denial)
- [ ] Format, lint, typecheck, tests and audit pass (commands from `package.json`)
- [ ] Standards checks pass: `§S1` denial tests, `§S4` labelled fields
- [ ] Diff contains only this stage's work
- [ ] No listing text in logs or fixtures beyond synthetic data
- [ ] `_state/PROGRESS.md` updated. This feature is named as the golden example there

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not keep looping, weaken a test, widen scope or add a workaround.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs covered, (4) new dependencies (none), (5) assumptions, (6) open questions, (7) human review focus: validators, authorization checks, the golden-example files. Then propose a Conventional Commit message (`feat(listing): add listing intake with validation`) and a PR description (summary, case IDs, test plan, security/privacy impact, AI-assistance record).

## Stop and ask if
LC-01, LC-02 or LC-03 are not answered or approved, an input limit has no source (DG-07), the docs and the owner differ on whether an empty bullet is valid, or any step would call Amazon.
