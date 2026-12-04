# 70 — Deploy to staging · ListingCheck

**Stage:** Ship
**Mode:** Agent with a human holding the credentials  ·  **Fresh chat:** no
**Run after:** `55`–`63` with no open critical or high findings. A release candidate is tagged `0.x`.
**Attach / @-reference:** `docs/operations/DEPLOYMENT.md`, `docs/engineering/TESTING_STRATEGY.md`, `docs/product/SCOPE.md` ("Proposed delivery gates"), `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S5, §S1, §S9), `_state/SPEC-LOCK.md`, `_state/PROGRESS.md`
**Anchor:** none
**Gate:** LC-01…LC-05 closed (the limit source, matching, ASIN label, export rules and fixtures must be approved before staging is shown for M2). LC-06 acknowledged.
**Human inputs needed:** the client-owned staging host with HTTPS, a staging PostgreSQL database, private export storage if used, staging secrets set by a human in the host's secret store, DNS if used, an approved synthetic fixture pack. The agent never receives production credentials.
**Produces:** a staging deployment, `docs/operations/STAGING-RECORD.md` (new file: version, migration, limit/keyword/export versions, smoke results), updated `_state/PROGRESS.md`. Deployment config files are protected: change only what this prompt requires and list them.

## Role
You are a release engineer deploying ListingCheck to a staging environment and proving it works.

## Context
- Runtime: one Next.js full-stack app and PostgreSQL. Staging mirrors production but with separate synthetic seller, database and export prefix (`DEPLOYMENT.md` "Environment separation").
- Deployment sequence (`DEPLOYMENT.md`): pin Node and dependencies, `npm ci`, `npm test`, `npm run build`. Provision PostgreSQL and private storage. Back up before migration, apply the controlled migration (proposed `npx prisma migrate deploy`). Deploy with `npm run start` behind HTTPS. Run F1–F4 smoke and failure cases.
- Smoke list (`DEPLOYMENT.md`): over-limit title/bullets/keywords, locale and byte-count edge cases, duplicate keywords, invalid ASIN label, unauthorised or failed export. Verify hand-counted limits and literal present/missing keywords for synthetic listings, limit version and update behaviour, ASIN label-only behaviour, checklist export and disclaimer.
- Confirm no Amazon API, scraper or lookup call occurs.
- Previous release is kept for rollback. Schema rollback may require a forward fix or a restore (`DEPLOYMENT.md` step 5).
- M2 reviewable pilot: demonstrate F1–F4 and failure handling on staging (`SCOPE.md`).
- Cases: `LC-X-OPS`, plus a re-run of `LC-F1`…`LC-F4`, `LC-X-NOAMZ` against staging.

## Task
1. Check the pre-flight list with the human: host, HTTPS, database, storage, secrets, env values approved (`LIMIT_*`, `KEYWORD_*`, `ASIN_LABEL_*`, `EXPORT_*`, `BACKUP_RETENTION_DAYS`, `LOG_LEVEL`).
2. Back up staging before migration. Apply migrations as a separate, ordered step. Record the migration IDs.
3. Deploy, then verify readiness, headers and HTTPS.
4. Create the staging operator with the `create-operator` script. The human enters the password. Do not print it.
5. Load the approved synthetic fixtures.
6. Run the smoke list and the F1–F4 pass and fail cases on staging. Record each result with listing ID, limit version, expected versus actual counts, keyword statuses and export ID.
7. Write the rollback step and prove it once on staging if schema-compatible. Otherwise document the forward-fix or restore path.
8. Write `docs/operations/STAGING-RECORD.md` and hand evidence to `55`.

## Process
1. **Explore (read-only):** read `DEPLOYMENT.md`, the README commands and the env schema.
2. **Plan:** reply with at most 6 bullets (steps, human tasks, rollback, risks). Ask for missing inputs. Stop for approval.
3. **Tests first:** the smoke script is written from the list above before deployment and run locally against the dev stack first.
4. **Implement:** deploy through the host's documented path. Never run a command against production.
5. **Verify:** smoke results recorded. Staging logs checked for listing text (must be none).
6. **Self-review the diff:** list every file changed, including deployment config.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: every command real and recorded, no secrets pasted into chat.
- Standards for this stage: `§S5` (staging mirrors production, migrations separate and backward-compatible, rollback written, logs to stdout), `§S1` (HTTPS, headers, secrets only in the host's secret store), `§S9`.
- Do not build features or fixes. Defects go to `90-bugfix.md`.
- Do not touch production, production credentials, DNS or domain registrars. Those are human-only tasks.
- Do not use real listings, real keywords or real seller data on staging until retention and access are approved in writing (`ARCHITECTURE.md`).
- No new dependencies. Never edit, skip, delete or loosen an existing test.
- Do not claim the deployment "is secure" or "is compliant". Do not mark any milestone approved.

## Acceptance (done means)
- [ ] Staging reachable over HTTPS with correct headers, readiness green
- [ ] Migrations applied after a backup, IDs recorded
- [ ] F1–F4 pass and fail smoke cases recorded with evidence
- [ ] Hand-counted counts and keyword statuses match for the fixture pack
- [ ] No Amazon call observed. No listing text in staging logs
- [ ] Rollback or forward-fix path written
- [ ] `docs/operations/STAGING-RECORD.md` complete. `_state/PROGRESS.md` updated
- [ ] Diff contains only this stage's files

## Failure budget
If the same step still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not work around the host, weaken a check or reach for production.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs exercised on staging, (4) new dependencies (none), (5) assumptions, (6) open questions, (7) human review focus: secrets handling, migration step, smoke results. Propose a Conventional Commit message (`docs: record staging deployment`) and PR description with the AI-assistance record.

## Stop and ask if
Any credential is missing, the host is undecided, a migration is destructive, a smoke case fails (record and stop), or someone asks to load real listing data before retention is approved.
