# 33 — Export files and private storage · ListingCheck

**Stage:** Build
**Mode:** Plan then Agent  ·  **Fresh chat:** no
**Run after:** `23` merged. `ExportBatch` and the checklist builder and escaper exist.
**Attach / @-reference:** `docs/product/PILOT_SPEC.md` (§2 F4), `docs/architecture/adr/ADR-004-matching-export.md`, `docs/operations/DEPLOYMENT.md` ("Client-owned prerequisites", "Environment separation"), `docs/engineering/TESTING_STRATEGY.md` (LC-F4), `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S1 File handling, §S5, §S3), `_state/SPEC-LOCK.md`, `_state/PLAN.md`
**Anchor:** the export module from `23-feature-F4.md`
**Gate:** LC-04 (format, retention), DG-09 (stored versus streamed, PDF in or out). Answered or approved in `_state/SPEC-LOCK.md`.
**Human inputs needed:** the storage choice (local private directory or a bucket) and whether PDF is in scope. If the owner approves only CSV/JSON streamed on request, this prompt reduces to the safe-delivery tests below and no storage code.
**Produces:** PDF writer (only if LC-04 selects PDF), private storage adapter (only if stored files are approved), safe-delivery tests.

## Role
You are a senior engineer adding private export-file handling to ListingCheck without exposing listing data.

## Context
- No uploads exist. Only generated exports are files (`PILOT_SPEC.md` F4). V5 File Handling applies to exports only.
- Storage is "private export storage if used" with `EXPORT_STORAGE_DIR` or `EXPORT_BUCKET`, `EXPORT_RETENTION_DAYS` (`DEPLOYMENT.md`). Separate export prefixes per environment.
- `ExportBatch.fileKey` points to the file. A failed export is retryable and does not alter the check (`ARCHITECTURE.md`).
- Exports carry listing text, so they are confidential: private, access-checked, short-lived links.
- Spreadsheet formula escaping applies wherever the format is spreadsheet-readable (`TESTING_STRATEGY.md` LC-F4-F).
- Retention and deletion need written agreement (`DEPLOYMENT.md` "Backups, retention and recovery ownership"). The purge script is built in `39`.
- Cases: `LC-F4-P`, `LC-F4-F`, `LC-X-RET`.

## Task
1. If PDF is approved: a PDF writer producing the same fields as `buildChecklist`, using a verified library, with text only (no remote fonts or images, no links), user text drawn as text and never interpreted as markup.
2. If stored files are approved: a storage adapter with `put`, `getStream` and `delete`. The key is server-generated and opaque (`exports/<env>/<opaque-id>.<ext>`), never derived from listing text. Path traversal impossible by construction. Files stored private. `fileKey` saved only after a successful write.
3. Download route: authorise the operator and `businessId` on every request, set `Content-Disposition` with a server-generated file name, `X-Content-Type-Options: nosniff`, the correct content type, `Cache-Control: private, no-store`. If signed URLs are used, they are short-lived and bound to the export ID.
4. Failure handling: a storage error produces a failed, retryable `ExportBatch` and no partial file. The retry reuses the export ID.
5. Safe-delivery tests, even in the streamed-only case.

## Process
1. **Explore (read-only):** read the attached docs, the F4 module and the storage env variables. Do not edit yet.
2. **Plan:** reply with at most 6 bullets (adapter, route, tests, risks). Ask if a gate is open. Stop for approval.
3. **Tests first:** failing tests with case IDs: operator A downloads their own export, operator B, worker and anonymous get denied (`LC-F4-F`); key never contains title, bullet or keyword text; two exports never share a key; a forced write failure leaves no file and a retryable batch; response headers are correct; CSV and PDF text cells starting with `=`, `+`, `-`, `@` are neutralised (`LC-X-RET`); a path-traversal-looking export ID is rejected. Show the right failures.
4. **Implement:** the smallest change that passes.
5. **Verify:** format, lint, typecheck, tests, audit.
6. **Self-review the diff:** list every file not in *Produces*.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: one adapter, no storage abstraction layer for providers the docs do not name.
- Standards for this stage: `§S1` (V5 File Handling: private storage, no user-derived paths, safe headers, signed URLs short-lived), `§S3` (confidential content, retention hook), `§S5` (storage config from env, timeouts).
- Do not build: user uploads, image or attachment handling, public buckets, permanent public links, email attachments, bulk zip export, a CDN, antivirus scanning (no uploads exist).
- No new dependency unless `_state/PLAN.md` names it. A PDF or storage SDK needs the full verification report: name, registry link, age, licence, reason.
- Never edit, skip, delete or loosen an existing test.
- Never log file contents or full keys with listing text. Do not change protected files.
- Use a temporary directory in tests and delete it afterwards.

## Acceptance (done means)
- [ ] `LC-F4-P` holds for every approved format
- [ ] `LC-F4-F`: denial, retryable failure and no partial file proven
- [ ] `LC-X-RET`: formula escaping proven for each spreadsheet-readable format
- [ ] Keys opaque, headers correct, download re-authorises every request
- [ ] Format, lint, typecheck, tests and audit pass
- [ ] Diff contains only this stage's work
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not keep looping, weaken a test or widen scope.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs covered, (4) new dependencies with link, age and licence, (5) assumptions, (6) open questions, (7) human review focus: the download route, the key generator, the writer's escaping. Then propose a Conventional Commit message (`feat(export): add private export storage and delivery`) and PR description with the AI-assistance record.

## Stop and ask if
LC-04 or DG-09 are unresolved, the storage location is not chosen, PDF would need a new heavy dependency not in the plan, or retention is undecided and a storage cleanup would delete data.
