# 71 — Backup, restore drill and incident runbook · ListingCheck

**Stage:** Ship
**Mode:** Agent with a human  ·  **Fresh chat:** no
**Run after:** `70`. Staging exists with synthetic data and at least one export.
**Attach / @-reference:** `docs/operations/DEPLOYMENT.md` ("Backups, retention and recovery ownership", "Minimal incident runbook"), `docs/handover/HANDOVER.md`, `docs/engineering/TESTING_STRATEGY.md` ("Security and operational checks"), `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S3, §S5), `_state/SPEC-LOCK.md`
**Anchor:** none
**Gate:** LC-04 (retention) and LC-05 (limit-update process). If retention is open, the runbook states the proposed baseline and marks it unapproved.
**Human inputs needed:** the client technical contact (owns database backups), a named incident contact, an isolated restore target, counsel review of the breach steps
**Produces:** `docs/operations/RUNBOOK.md` (new file), `docs/operations/RESTORE-DRILL.md` (new file with the recorded drill), updated `_state/PROGRESS.md`.

## Role
You are a site reliability engineer writing and proving a small, honest runbook for a single-operator Next.js + PostgreSQL tool.

## Context
- The client seller/agency owner owns listing/limit/export retention. The client technical contact owns database backups (`DEPLOYMENT.md`).
- Proposed baseline until LC-04 and LC-05 close: daily encrypted PostgreSQL and private-export backups, seven daily copies, stored separately from production credentials. Restore at least one isolated sample before M3 and after material schema changes. Recovery point and time and acceptable data loss are not sold as an SLA.
- Incident scenarios in the docs: incorrect limits or matching, listing/data exposure, bad deploy or migration, database or storage outage (`DEPLOYMENT.md`).
- Monitoring: limit-count/match errors, export failures, limit-version drift, database health, backup age. Alerts go through one client-approved channel and never carry listing payloads or secrets.
- The docs' incident runbook has no breach-intimation steps. `02-STANDARDS.md §S3` requires informing each affected person and the Data Protection Board without delay, with a detailed report within 72 hours. Counsel confirms applicability and dates (13 May 2027).
- Support contact, production URL, commands, health path, observability destination and recovery test results are listed as "not supplied" at handover (`DEPLOYMENT.md`).
- M3 needs restore evidence (`SCOPE.md`). Case: `LC-X-OPS`.

## Task
1. Write `docs/operations/RUNBOOK.md`: environments, how to take and verify a backup, how to restore, retention and purge procedure (`purge-expired` dry-run first), secret rotation steps (`SESSION_SECRET`, database and storage credentials, operator passwords), health and readiness paths, alert list, rollback steps, and the four incident procedures from `DEPLOYMENT.md`.
2. Incident procedure for incorrect limits or matching: stop review and export, preserve limit and keyword versions, identify affected listings by limit version and date range using a documented read-only query, obtain owner correction, create a new limit version, require re-check, never present results as Amazon approval.
3. Add a breach-response section: detect, contain (revoke sessions and exports, rotate secrets), assess what, when, how many and which data using audit entries, notify the client owner, the client's counsel decides on notifications and the 72-hour report. Mark it "for counsel review".
4. Perform a restore drill on an isolated staging copy: take a backup, restore it into a separate database, run readiness, verify one representative listing, its limit version, keyword results and export, and compare checksums or row counts with the source. Record commands, durations and results in `docs/operations/RESTORE-DRILL.md`.
5. Record what could not be verified (for example client-owned backup scheduling) as open items for the human.

## Process
1. **Explore (read-only):** read the attached docs, the deployed staging record and the scripts.
2. **Plan:** reply with at most 6 bullets (documents, drill steps, human tasks, risks). Stop for approval.
3. **Tests first:** write the drill checklist with expected results before running it.
4. **Implement:** run the drill on staging data only and write the files from real output.
5. **Verify:** a second person or a fresh agent can follow the runbook commands without outside knowledge. Every command in the runbook was run at least once.
6. **Self-review the diff:** only the two new docs and the progress ledger.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: numbered steps, real commands, no filler.
- Standards for this stage: `§S5` (backups drilled and recorded, rollback written, admin tasks as scripts), `§S3` (breach readiness, retention, backup retention, personal data out of logs), `§S1` (no secrets in the document).
- Do not build: monitoring stacks, new endpoints, automatic backup tooling the client did not choose.
- Never touch production. Never restore over a live database. Restore only into an isolated target.
- No new dependencies. Never edit, skip, delete or loosen an existing test. Do not edit existing `docs/` files.
- Do not claim DPDP compliance. Do not state legal deadlines as fact: write "confirm with counsel".
- Do not include real contact details, tokens or hostnames you were not given.

## Acceptance (done means)
- [ ] `docs/operations/RUNBOOK.md` covers backup, restore, retention, rotation, health, alerts, rollback and the four incident procedures
- [ ] Breach section present and marked for counsel review
- [ ] `docs/operations/RESTORE-DRILL.md` records a real isolated restore with verification of one listing, limit version, results and export
- [ ] Unverified items listed
- [ ] Diff contains only the new docs and the ledger
- [ ] `_state/PROGRESS.md` updated. Drill evidence handed to `55` for `LC-X-OPS`

## Failure budget
If the same step still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not fake a drill result.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs covered (`LC-X-OPS` part), (4) new dependencies (none), (5) assumptions, (6) open questions, (7) human review focus: restore verification, breach steps, rotation steps. Propose a Conventional Commit message (`docs: add runbook and recorded restore drill`) and PR description with the AI-assistance record.

## Stop and ask if
No isolated restore target exists, backup tooling is undecided by the client, or any step would touch production or real listing data.
