# 39 — Privacy, retention and data inventory · ListingCheck

**Stage:** Build
**Mode:** Plan then Agent  ·  **Fresh chat:** no
**Run after:** `14`, `15`, `16`, `23`, `33`. Tables, operator auth, audit writer and export storage exist.
**Attach / @-reference:** `docs/architecture/ARCHITECTURE.md` ("Security and privacy model"), `docs/operations/DEPLOYMENT.md` ("Backups, retention and recovery ownership"), `docs/handover/HANDOVER.md`, `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S3, §S5), `_state/SPEC-LOCK.md`, `_state/PLAN.md`
**Anchor:** the one-off `create-operator` script from `15-auth-permissions.md`
**Gate:** LC-04 (listing, keyword and export retention and deletion), DG-10 (deletion mechanism), LC-05 (limit-update process). Answered or approved in `_state/SPEC-LOCK.md`.
**Human inputs needed:** written retention values (`EXPORT_RETENTION_DAYS`, `BACKUP_RETENTION_DAYS`, listing and keyword retention). Counsel review of the data inventory.
**Produces:** a `purge-expired` script, an `erase-operator-data` script, a new file `docs/handover/DATA_INVENTORY.md` (new file only, existing docs untouched), tests. No scheduler.

## Role
You are a senior engineer adding the technical privacy hooks a small single-operator tool needs.

## Context
- Personal data is minimal: operator login identity. Listing text, keywords, ASIN labels and exports are confidential business content (`ARCHITECTURE.md` "Security and privacy model"). `MINORS` and `SENSITIVE_DATA` are NO.
- No end-user data is collected, so no consent screen exists. Do not add one without an owner decision.
- Listing and keyword data stay out of logs and public URLs. Use synthetic listings until production retention and access are approved (`ARCHITECTURE.md`, `TESTING_STRATEGY.md`).
- Retention and deletion require written agreement. The client owner owns listing/limit/export retention and the client technical contact owns database backups. Proposed baseline: daily encrypted PostgreSQL and private-export backups, seven daily copies (`DEPLOYMENT.md`).
- Retention is configured by `EXPORT_RETENTION_DAYS` and `BACKUP_RETENTION_DAYS` (`DEPLOYMENT.md`). No scheduler or worker exists (`ADR-004`), so deletion is a one-off script run by a person or by the client's own cron.
- Prior export evidence must survive limit updates (`LC-X-VER`). Retention must not silently delete evidence inside the retention window.
- Offboarding is the client's responsibility (`ADR-003`).
- DPDP technical hooks are in `02-STANDARDS.md §S3`. Dates and applicability are for the client's counsel.
- Cases: `LC-X-RET`, `LC-X-LOG`.

## Task
1. `purge-expired` script: dry-run by default (prints counts only, never listing text), `--apply` required to delete. Removes export files and `ExportBatch` rows older than `EXPORT_RETENTION_DAYS`, and applies the approved rule for listings and keywords. Writes an audit entry with counts. Refuses to run against a production-like environment without an explicit confirm flag and prints the environment first.
2. `erase-operator-data` script: given an operator ID, exports a copy of that operator's identity data for the access request and, with `--apply`, deletes the operator, sessions and (if the owner agrees) the business's listing data. Dry-run by default. Audit entry holds IDs only.
3. `docs/handover/DATA_INVENTORY.md` listing each data kind, where it is stored, who sees it, retention, processors. The wording says "processing as configured", and never "compliant".
4. Tests with a real disposable database: dry-run deletes nothing; apply deletes only expired rows; unexpired exports and prior-version evidence remain; counts in audit match; no listing text appears in script output or logs.

## Process
1. **Explore (read-only):** read the attached docs, the schema, the storage adapter and the `create-operator` script. Do not edit yet.
2. **Plan:** reply with at most 6 bullets (scripts, deletion rules, tests, risks). Ask if retention values are missing. Stop for approval.
3. **Tests first:** write failing tests per Task item 4 with `LC-X-RET` and `LC-X-LOG` in the names. Show the right failures.
4. **Implement:** the smallest change that passes.
5. **Verify:** format, lint, typecheck, tests, audit.
6. **Self-review the diff:** list every file not in *Produces*.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: small scripts, explicit flags, no hidden endpoints (`§S5`).
- Standards for this stage: `§S3` (data inventory, retention, rights, breach-readiness logs), `§S5` (admin tasks are one-off scripts), `§S1` (no personal or listing data in logs, audit by IDs).
- Do not build: consent screens, cookie banners, a rights portal, a retention scheduler or worker, analytics, an admin UI, an endpoint for deletion.
- No new dependency unless `_state/PLAN.md` names it.
- Never edit, skip, delete or loosen an existing test.
- Never run a script with `--apply` against anything except a disposable test database inside tests.
- Do not claim compliance in any document. Mark every legal point "for counsel review".
- Do not change protected files.

## Acceptance (done means)
- [ ] `LC-X-RET`: dry-run deletes nothing, apply deletes only expired data, evidence inside retention is kept
- [ ] `LC-X-LOG`: script output and logs contain no listing text
- [ ] Erase script exports and removes an operator's identity data in a test
- [ ] Data inventory file lists data kinds, storage, access, retention and processors
- [ ] Format, lint, typecheck, tests and audit pass
- [ ] Diff contains only this stage's work
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not keep looping, weaken a test or widen scope.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs covered, (4) new dependencies (none), (5) assumptions, (6) open questions, (7) human review focus: deletion queries, the `--apply` guards, the data inventory wording. Then propose a Conventional Commit message (`feat(privacy): add retention purge and erase scripts`) and PR description with the AI-assistance record.

## Stop and ask if
Retention values are not agreed in writing, a deletion rule could remove evidence the client needs for acceptance, a step requires running against production data, or the owner asks for consent or notice screens (needs a decision and counsel input).
