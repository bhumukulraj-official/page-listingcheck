# 72 — Handover documentation · ListingCheck

**Stage:** Ship
**Mode:** Agent  ·  **Fresh chat:** no
**Run after:** `70`, `71`, `63`. The code is final for the milestone and `docs/engineering/TEST_EVIDENCE.md` is filled in.
**Attach / @-reference:** `docs/handover/HANDOVER.md`, `docs/operations/DEPLOYMENT.md`, `docs/operations/RUNBOOK.md`, `docs/handover/DATA_INVENTORY.md`, `_state/DEPENDENCY-AUDIT.md`, `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S3, §S13, §S8), `_state/PROGRESS.md`
**Anchor:** the structure of `docs/handover/HANDOVER.md` (read-only reference)
**Gate:** LC-05 (limit-update process and acceptance signatory), LC-06 (IP, warranty, support) for the terms section. Unanswered items are listed as open, never filled in.
**Human inputs needed:** the named signatory, the limit-update owner, support contact, production URL (if any) and hosting details, supplied by the human
**Produces:** `docs/handover/HANDOVER-PACK.md` (new file), updated `README.md` of the built app, `CHANGELOG.md`, `docs/architecture/AS-BUILT.md` (new file). Existing planning docs stay unchanged.

## Role
You are a technical writer-engineer documenting what ListingCheck is, from the final code, for the client who will own it.

## Context
- Handover checklist items (`HANDOVER.md`): approved agreement, source repository and licence terms, F1–F4 workflow evidence, staging application, database schema and migrations with a tested restore, private checklist export, providers and credentials (client-owned hosting/storage, rotated secrets, no Amazon API or scraper), operational transfer, final acceptance.
- Product-specific artifacts to verify: counting with stored limit version, source and update owner, literal keyword matching, label-only ASIN, export with approved format/fields/disclaimer and retention, permission evidence, no Amazon call (`HANDOVER.md`).
- Transfer: source, lockfile, commands, redacted `.env.example`, migrations, limit/keyword/export versions, synthetic fixtures, checklist samples, known limitations. Invite the client to its own hosting and storage. Rotate temporary secrets. Remove developer access only after the client verifies limits, matching, export and restore.
- Current truthful description: "proposed ListingCheck stored-limit checklist pilot for one seller/agency operator" until real evidence and acceptance exist (`HANDOVER.md`).
- Documentation records what exists, not what was intended. `CHANGELOG.md` uses Keep a Changelog 1.1.0. Versions are `0.x` until the named signatory accepts at M3 (`02-STANDARDS.md §S8`).
- Excluded from the price: 24/7 support, penetration-test certification, legal/tax certification, data migration (`SCOPE.md`).

## Task
1. `docs/architecture/AS-BUILT.md`: modules and folders as they exist, data model as migrated (including the DG-05 snapshot design), state machine as coded, auth and session mechanism chosen, export formats implemented, environment variables actually read, scripts.
2. `docs/handover/HANDOVER-PACK.md`: deliverable register with real evidence links (commit, tag, evidence file, staging record, restore drill), data inventory summary and processor list (hosting, database, storage, backup) with the retention values approved, secret list with rotation steps, dependency and licence list from `_state/DEPENDENCY-AUDIT.md`, known limitations (no live Amazon rule feed, stored limits are a snapshot, literal matching only, one operator, no support SLA), open items and open decisions, limit-update procedure and owner, offboarding steps.
3. `CHANGELOG.md` in Keep a Changelog 1.1.0 format. `README.md` of the app with only real commands, verified by running them.
4. A "what the client must still do" list: own hosting and billing, backups, limit updates against Amazon's current help page, retention approval, counsel review items.
5. A statement that no result is an Amazon compliance, ranking or approval claim.

## Process
1. **Explore (read-only):** read the final code, migrations, env schema, CI and the evidence files. Run each documented command once to confirm it works.
2. **Plan:** reply with at most 6 bullets (documents, facts needing the human, risks). Stop for approval.
3. **Tests first:** not applicable. A command in the docs that fails when run is a defect in the docs: fix the docs.
4. **Implement:** write only from facts found in the code and evidence. Mark anything unknown "not supplied".
5. **Verify:** every environment variable, command and path in the docs exists. Every evidence link resolves.
6. **Self-review the diff:** list every file changed. Existing planning docs and `internal-files/` are untouched.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: plain facts, short sentences, no marketing language.
- Standards for this stage: `§S13` (README real commands, as-built architecture, handover pack contents), `§S3` (data inventory, processors, retention, breach steps referenced), `§S8` (changelog, SemVer `0.x`).
- Do not build: code. Do not invent hosting details, URLs, contacts, dates or acceptance results.
- Do not write that the product "is compliant", "is secure", "is delivered" or "is accepted".
- No new dependencies. Never edit, skip, delete or loosen an existing test.
- Do not edit `HANDOVER.md`, other planning docs or `internal-files/`. Proposed updates to them belong in `73`.
- Do not include secrets, real listing data or personal data.

## Acceptance (done means)
- [ ] `AS-BUILT.md`, `HANDOVER-PACK.md`, `CHANGELOG.md` and the app `README.md` exist and match the code
- [ ] Every documented command ran successfully once
- [ ] Data inventory, processors, retention, secrets and rotation, licences, limitations, open items and limit-update owner listed
- [ ] No unsupported claim of compliance, security, delivery or acceptance
- [ ] Diff contains only docs and changelog
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not describe features that do not exist.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands run and results, (3) case IDs referenced, (4) new dependencies (none), (5) assumptions, (6) open questions, (7) human review focus: limitations list, processor list, any "not supplied" item. Propose a Conventional Commit message (`docs: add as-built docs and handover pack`) and PR description with the AI-assistance record.

## Stop and ask if
The code and the planning docs disagree on a fact (report it, document the code), a required fact is unknown, or you are asked to describe the product as accepted or compliant.
