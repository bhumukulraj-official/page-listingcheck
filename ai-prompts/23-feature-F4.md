# 23 — Feature F4: Export checklist · ListingCheck

**Stage:** Build
**Mode:** Plan then Agent  ·  **Fresh chat:** no
**Run after:** `20`–`22`. A listing can reach `reviewed`. Run `33-files-and-storage.md` right after this prompt if LC-04 selects stored files or PDF. If it selects CSV or JSON streamed on request, `33` only adds the safe-delivery tests.
**Attach / @-reference:** `docs/product/PILOT_SPEC.md` (§2 F4, "State and action rules"), `ADR-004-matching-export.md`, `docs/engineering/TESTING_STRATEGY.md` (LC-F4), `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S1, §S6, §S7), `_state/SPEC-LOCK.md`, `_state/PLAN.md`
**Anchor:** the F1 intake module (`20-feature-F1.md`) and the F3 check/state-machine module (`22-feature-F3.md`)
**Gate:** LC-04 (format, fields, disclaimer, retention), LC-02 (status wording), DG-09 (export ID generation, re-export, stored versus streamed), DG-12 (timestamp timezone). All answered or approved in `_state/SPEC-LOCK.md`.
**Human inputs needed:** owner-approved disclaimer text and field list
**Produces:** export domain module, `ExportBatch` persistence, export action and download route, export screen, tests. Protected files: none.

## Role
You are a senior engineer building a safe, idempotent, versioned checklist export for ListingCheck.

## Context
- Actor: operator. Input: checked listing, limit-set version, keyword results and the approved export format. Output: CSV/JSON/PDF checklist per LC-04 with field counts/limits, keyword status, ASIN label, timestamp and the source/version disclaimer (`PILOT_SPEC.md` F4).
- Only the operator's own listing is exported. Fields are bounded and formula-escaped where applicable. Export is idempotent by export ID.
- Empty state: no completed check shows a true empty export state. Error state: export failure is visible and retryable, and does not alter the check.
- Permission failure: anonymous and cross-operator export is denied. Worker cannot export.
- State: successful export `reviewed → exported`. A failed export leaves `reviewed` and a retryable export (`ARCHITECTURE.md`). A new limit version preserves prior export evidence.
- Synchronous generation with export ID, version metadata and spreadsheet-formula escaping (`ADR-004`).
- `ExportBatch(id, listingCheckId, limitSetVersion, exportNumber, format, status, fileKey, createdAt)`, unique export ID/number (`ARCHITECTURE.md`).
- Nothing is published to Amazon (`SCOPE.md` F4).
- Cases: `LC-F4-P`, `LC-F4-F`, `LC-X-ST` (export transitions), `LC-X-VER` (prior exports preserved), `LC-X-RET` (formula escaping).

## Task
1. Pure `buildChecklist(checkRun)` returning the approved fields only: per-field count, limit and status, per-keyword status, matched field and count, ASIN label, generated-at (timezone per DG-12), limit source, version, effective date and the approved disclaimer.
2. Pure `escapeSpreadsheetCell(value)`: any string starting with `=`, `+`, `-`, `@`, tab or carriage return is neutralised by a leading apostrophe or the approved method. Applies to every cell that can contain user text (title, bullets, keywords, ASIN label). Property-style test over a list of hostile inputs.
3. Format writers for the approved format(s). CSV via a verified library or a small hand-written writer that quotes correctly. JSON with fixed key order. PDF is covered in `33`.
4. `createExport(operator, listingId, exportId, expectedVersion)`: scope check, state must be `reviewed` (or the DG-09 rule), one transaction that creates one `ExportBatch` per export ID (a repeat returns the same batch), sets `exported` only after the file is produced. On failure leave `reviewed`, record a failed batch that can be retried, and write an audit entry.
5. Download route that re-checks ownership on every request. No guessable or listing-derived file names. Opaque IDs in URLs.
6. UI: export button on `reviewed` results, format choice if more than one is approved, true empty state when no completed check exists, retryable error with a live-region message, history of earlier exports with their limit versions.
7. Audit entries for export success, failure and denied attempts.

## Process
1. **Explore (read-only):** read the attached docs, the F1 and F3 modules and the state machine. Do not edit yet.
2. **Plan:** reply with at most 6 bullets (functions, files, tests, risks). Ask on any open gate. Pick the most conservative reading where the docs are silent and say so.
3. **Tests first:** failing tests with case IDs. Pass: export has counts, limits, keyword status, ASIN label, timestamp, source/version and disclaimer, with the expected cells written by hand. Fail: no completed check gives the empty state; a forced writer failure leaves `reviewed` and a retryable batch; same export ID twice yields one batch; anonymous, worker and operator B cannot export or download; formula cells (`=1+1`, `+cmd`, `-2`, `@SUM`, tab, CR) are escaped in every user-text cell; a new limit version leaves earlier exports unchanged; export of a `draft` or `checked` listing is rejected with 409. Show the right failures.
4. **Implement:** the smallest change that passes.
5. **Verify:** format, lint, typecheck, unit and integration tests, audit.
6. **Self-review the diff:** list every file not in *Produces*.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: pure builders and escapers, thin handler, copy F1's structure.
- Standards for this stage: `§S1` (ownership check on download, formula escaping, no listing text in logs), `§S6` (idempotency by export ID, transaction, opaque IDs, `timestamptz`), `§S7` (hand-written expected cells, deterministic clock and IDs).
- Do not build: publishing or uploading to Amazon, email or share links, scheduled exports, bulk export of many listings, PDF unless LC-04 selects it, export of other operators' data.
- No new dependency unless `_state/PLAN.md` names it. CSV or PDF libraries need the full verification report.
- Never edit, skip, delete or loosen an existing test.
- The disclaimer text is exactly what the owner approved. It never says "compliant", "approved by Amazon" or "ranking".
- Do not change protected files.

## Acceptance (done means)
- [ ] `LC-F4-P`: the export contains field counts/limits, keyword status, ASIN label, timestamp and limit source/version disclaimer
- [ ] `LC-F4-F`: empty state is true, failure is retryable and leaves the check unchanged, anonymous and cross-operator export denied, formula cells escaped
- [ ] `LC-X-ST`, `LC-X-VER`, `LC-X-RET` covered
- [ ] Format, lint, typecheck, tests and audit pass
- [ ] Diff contains only this stage's work
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not keep looping, weaken a test, widen scope or add a workaround.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs covered, (4) new dependencies (none unless approved), (5) assumptions, (6) open questions, (7) human review focus: the escaper, the download route's ownership check, the disclaimer text. Then propose a Conventional Commit message (`feat(export): add versioned checklist export`) and PR description with the AI-assistance record.

## Stop and ask if
LC-04 or DG-09 are unanswered and unapproved, the owner wants a format not yet approved, export would need to leave the operator's scope, or the disclaimer wording is not owner-approved.
