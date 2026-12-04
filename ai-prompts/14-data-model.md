# 14 — Data model · ListingCheck

**Stage:** Start
**Mode:** Plan then Agent  ·  **Fresh chat:** no
**Run after:** `12` and `13`. Scaffold, integration test setup against a disposable PostgreSQL, and `_state/PLAN.md` exist.
**Attach / @-reference:** `docs/architecture/ARCHITECTURE.md` ("Conceptual data model and access", "State flow and invariants"), `adr/ADR-002-data.md`, `docs/product/PILOT_SPEC.md`, `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S6, §S1), `_state/SPEC-LOCK.md`, `_state/PLAN.md`
**Anchor:** none yet
**Gate:** LC-01 (`LimitSet.countingRule`, `LimitRule.field` values), LC-02 (keyword normalisation and duplicate rule), LC-03 (`asinLabel` column and length), LC-04 (`ExportBatch.format`, retention), DG-02, DG-05, DG-06, DG-09, DG-11. Each must be answered or approved as an assumption in `_state/SPEC-LOCK.md`.
**Human inputs needed:** approval of the schema for DG-05 (how check runs are snapshotted)
**Produces:** schema, reversible migrations, DB constraints, synthetic seed, DB integration tests. Applied migrations become protected after merge. One new ADR file under `docs/architecture/adr/` (new file only, no edits to existing docs) is allowed if the owner approves a deviation.

## Role
You are a senior backend engineer designing the PostgreSQL schema for a versioned, auditable listing checker.

## Context
- Entities (`ARCHITECTURE.md`): `ListingCheck(id,businessId,title,bullets,asinLabel,status,limitSetVersion,createdAt)`, `LimitSet(id,businessId,version,source,effectiveDate,countingRule,status,approvedBy)`, `LimitRule(id,limitSetId,field,limitValue)`, `Keyword(id,listingCheckId,value,normalizedValue)`, `KeywordResult(id,listingCheckId,keywordId,limitSetVersion,status,matchedField,matchCount)`, `FieldResult(id,listingCheckId,field,count,limitValue,status)`, `ExportBatch(id,listingCheckId,limitSetVersion,exportNumber,format,status,fileKey,createdAt)`, `AuditEntry(actor,action,resource,timestamp,outcome)`.
- All entities carry stable IDs, business scope and created/updated timestamps. Checks and exports retain the listing, keyword and limit-set versions (`ARCHITECTURE.md`).
- Unique `KeywordResult` per check + keyword + limit version. Unique export ID/number (`ADR-002`).
- Statuses: `draft`, `checked`, `reviewed`, `exported`. A stale version is rejected (`ARCHITECTURE.md` "State flow and invariants").
- Exactly five bullet slots. Prior results and export evidence are preserved when a limit set or listing changes (`PILOT_SPEC.md` "State and action rules").
- Timestamps `timestamptz` UTC. Opaque public IDs. No money fields (`02-STANDARDS.md §S6`).
- An operator user table is added by `15`. `businessId` references the operator's business here.

## Task
Create the schema and migrations:
1. Tables for every entity above, plus the identity tables only if `_state/PLAN.md` puts them here. Add what DG-05 requires so edits do not overwrite prior results: for example an immutable `CheckRun` snapshot (listing text, keywords, limit version) that `FieldResult`, `KeywordResult` and `ExportBatch` reference. Document the choice in an ADR under `docs/architecture/adr/` ONLY if the owner approves a deviation from the docs. Otherwise record it in `_state/SPEC-LOCK.md`.
2. Constraints: `businessId` NOT NULL on every table with a foreign key to the business. Check constraints on status values, non-negative counts and limits, five bullet slots. Unique constraints listed above plus unique `(limitSetId, field)` per rule and unique `(businessId, version)` per limit set. Only one `approved` limit set per business at a time (partial unique index) if DG-02 says so.
3. Indexes on every foreign key and on `(businessId, status, createdAt)`.
4. Reversible migrations (Prisma needs raw SQL for check constraints and partial indexes).
5. Synthetic seed: two businesses (A and B) each with one operator placeholder, one approved limit set with obviously synthetic limits, and three synthetic listings. Business B exists so cross-operator tests have a target. Nothing realistic: no real brand names, ASINs or Amazon limit values presented as authoritative.

## Process
1. **Explore (read-only):** read attached docs, the scaffold, the test DB setup. Note naming and ORM conventions.
2. **Plan:** reply with at most 6 bullets (tables, constraints, snapshot design, seed, risks). Ask on any open gate. Stop for approval.
3. **Tests first:** write DB-level integration tests: duplicate `KeywordResult` rejected, duplicate export number rejected, bad status rejected, 6th bullet slot rejected, cross-business foreign-key mismatch rejected, second approved limit set rejected. Show them failing for the right reason.
4. **Implement:** schema and migrations to pass them.
5. **Verify:** migrate up, down, up on a disposable DB. Run format, lint, typecheck, tests.
6. **Self-review the diff:** list every file not in *Produces*.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: domain names for columns, no generic `data` JSON blobs for core fields, no unused columns.
- Standards for this stage: `§S6` (constraints in DB, `timestamptz`, indexes, opaque IDs), `§S1` (tenant column on every table, parameterised access), `§S3` (store no more personal data than operator identity).
- Do not build: tables for Amazon responses, ASIN lookups, ranking history, jobs or queues, payments, users beyond one operator per business, public share tokens.
- No new dependency unless `_state/PLAN.md` names it.
- Never edit applied migrations or existing tests. Seeds are synthetic only.
- Do not store listing text outside the `ListingCheck`/snapshot tables. No copy of it in `AuditEntry`.
- Seed script must refuse to run when `NODE_ENV` is production-like.

## Acceptance (done means)
- [ ] Schema matches `ARCHITECTURE.md` entities and the approved DG-05 design
- [ ] DB tests prove the uniqueness, status, five-slot and business-scope constraints (groundwork for `LC-F1-F`, `LC-X-IDEM`, `LC-X-VER`)
- [ ] Migrations reversible and re-runnable on a disposable DB
- [ ] Format, lint, typecheck, tests and audit pass
- [ ] Standards checks pass: `§S6` constraints and indexes, `§S1` business scope on every table
- [ ] Diff contains only this stage's work
- [ ] Seed contains synthetic data only and refuses production
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not keep looping, weaken a test, widen scope or add a workaround.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs covered (groundwork), (4) new dependencies (none), (5) assumptions, (6) open questions, (7) human review focus: migration SQL, constraints, snapshot design. Then propose a Conventional Commit message (`feat(db): add versioned listing check schema`) and PR description with the AI-assistance record.

## Stop and ask if
LC-01 to LC-04 values are unanswered and unassumed, the docs' single `limitSetVersion` column cannot satisfy "preserves prior results" without a new entity and the owner has not approved it, or a migration would be destructive.
