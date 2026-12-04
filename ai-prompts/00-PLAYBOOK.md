# 00 — Playbook for the human · ListingCheck

## 1. What this is
- **Product:** a single-operator pre-upload checker for Amazon listings. Paste title, five bullets, keywords and optional ASIN label. Count characters against a client-approved stored limit set, show literal present/missing keywords, export a checklist. No Amazon call, no rewriting, no ranking claim.
- **Stack:** Next.js full-stack app, PostgreSQL, Node.js, npm (Prisma proposed). TypeScript, auth library, test runner and host are not fixed by the docs: `10` records them as assumptions.
- **Budget and gates:** ₹30,000 fixed. M1 scope feasibility (F1 inputs, sample data, permissions). M2 reviewable pilot (F1–F4 and failure handling on staging). M3 handover (acceptance tests, repo, deployment instructions, restore evidence, named signatory).
- Everything the agents need is in this repo: `docs/`, `internal-files/`, `ai-prompts/`.

## 2. Run order
Run in this order. `16` runs before any `20+` prompt. Use one stage per chat for long stages. Commit after each green stage.

| Prompt | Mode | Fresh chat | Attach | Artifact | Checkpoint question for you |
|---|---|---|---|---|---|
| 10 discovery-spec-lock | Plan, read-only | yes | all `docs/`, `01`, `02` | `_state/SPEC-LOCK.md` | Did the owner answer LC-01…LC-05 or approve each labelled assumption? |
| 11 plan | Plan | yes | docs, `01`, `02`, SPEC-LOCK | `_state/PLAN.md` | Approve PLAN before running 12? |
| 12 scaffold | Agent | yes | `01`, `02`, PLAN | app skeleton, tooling, README | Are pinned versions and the new dependency list acceptable? |
| 13 ci-guardrails | Agent | yes | `01`, `02` | CI, CODEOWNERS, PR template | Have you enabled branch protection (human task)? |
| 14 data-model | Agent | no | `ARCHITECTURE.md`, ADR-002, SPEC-LOCK | schema, migrations, seed | Are constraints reviewed by a human? |
| 15 auth-permissions | Agent | no | ADR-003, SPEC-LOCK | auth, roles, denial tests | Is the operator provisioning approach approved? |
| 16 cross-cutting-foundations | Agent | no | `02` §S1, §S5, §S6 | logger, env, error envelope, headers | Do logs show no listing text? |
| 20 F1 intake | Plan then Agent | no | PILOT_SPEC F1 | intake. **Golden example** | Review closely: later prompts copy it |
| 21 F2 limits | Plan then Agent | no | F2, ADR-002/004 | limit sets, counting | Do hand-counted fixtures match? |
| 22 F3 keywords + check run | Plan then Agent | no | F3, state rules | matching, check, review | Is every transition tested? |
| 23 F4 export | Plan then Agent | no | F4, LC-04 | export | Does the owner approve the disclaimer text? |
| 33 files-and-storage | Agent | no | LC-04, F4 | export generation/storage | Is the format approved? |
| 38 ui-states-and-a11y | Agent | no | `02` §S4 | shared UI states | Did you click through on a phone? |
| 39 privacy-retention | Agent | no | `02` §S3 | purge/erase scripts, inventory | Is retention approved (LC-04)? |
| 50–52 | Agent | 50, 51, 52 may share a chat | TESTING_STRATEGY | tests | Is any case still `NOT RUN`? |
| 53 negative/security | Agent | **yes, from docs only** | docs, `02` §S1 | denial tests | Did a human review them? |
| 54 concurrency | Agent | no | state rules | race tests | Deterministic? |
| 55 evidence | Agent | no | TESTING_STRATEGY | `docs/engineering/TEST_EVIDENCE.md` | Anything marked pass without a run? |
| 56, 57 | Agent | no | `02` §S4, §S12 | a11y and perf records | Numbers recorded? |
| 60 self-review | Agent | no | the diff | cleanup commits | Read every changed file |
| 61 security review | Read-only+fix list | no | `02` §S1 | findings | Triage findings |
| 62 independent review | Read-only | **yes** | docs, repo | findings only | Accept or reject each |
| 63 supply chain | Agent | no | lockfile | audit table | Any blocking licence? |
| 70 staging deploy | Agent + human | no | DEPLOYMENT | staging, smoke record | Who holds the host account? |
| 71 backup/restore | Agent + human | no | DEPLOYMENT | runbook, restore drill record | Counsel reviewed the breach steps? |
| 72 handover docs | Agent | no | final code | handover pack, `CHANGELOG.md` | Does it match the code? |
| 73 release gate | Read-only | yes | everything | gate report | Sign off is yours, not the agent's |
| 90–93 | on demand | yes | see file | — | — |

Run `55` first after `54`, then `56` and `57`, then re-run `55` to add their numbers, and re-run it once more after `70` and `71` so `LC-X-OPS` has a recorded result. `73` needs this final run.

Prompts `11`, `91` and the review prompts use Plan or read-only mode. Run `53` and `62` in fresh chats. If the agent drifts, revert and refine the prompt instead of patching with follow-ups.

## 3. Traceability (case → prompt → level)
Cases F1–F4 come from `docs/engineering/TESTING_STRATEGY.md`. `LC-X-*` IDs are assigned by this suite for the extra checks listed there. Same table with status lives in `_state/PROGRESS.md`.

| Case | Prompt(s) | Level |
|---|---|---|
| LC-F1-P, LC-F1-F | 20, 53 | unit + integration; e2e journey J1 (52) |
| LC-F2-P, LC-F2-F | 21, 53 | unit + integration; J1 |
| LC-F3-P, LC-F3-F | 22, 53 | unit + integration; J1 |
| LC-F4-P, LC-F4-F | 23, 33, 53 | unit + integration; J1 |
| LC-X-ST | 22, 23, 50 | unit + integration |
| LC-X-CNT | 21, 22, 50 | unit |
| LC-X-IDEM | 22, 54 | integration |
| LC-X-VER | 21, 22, 23, 54 | integration; e2e journey J2 (52) |
| LC-X-NOAMZ | 16, 51, 53 | integration |
| LC-X-SEC | 15, 53 | integration |
| LC-X-LOG | 16, 53 | integration |
| LC-X-RET | 33, 39, 50 | unit + integration |
| LC-X-OPS | 55, 70, 71 | recorded manual run |

E2E journeys (52): J1 paste → check → review → export. J2 limit-set update → re-check required → prior export still intact. J3 anonymous request is sent to login.

## 4. Open-decision register
Run `10` first. The owner must answer (or approve a labelled assumption in `_state/SPEC-LOCK.md`) before the gated prompts. Docs say unresolved LC-01…LC-05 items "must be closed before a development prompt is treated as build-ready".

| ID | Decision | Owner | Blocks |
|---|---|---|---|
| LC-01 | Authoritative limit source, character/byte/locale counting, version, update owner | Client seller/agency + Studio lead | 14, 16 (values), 20, 21, 22, 70 |
| LC-02 | Keyword matching, locale, duplicates, present/missing semantics | Client seller/agency | 14, 20, 22, 23 |
| LC-03 | ASIN label format, label-only | Client seller/agency | 14, 20 |
| LC-04 | Export format, fields, disclaimer, retention | Client seller/agency | 14, 23, 33, 39 |
| LC-05 | Representative listings/keywords, acceptance signatory, limit-update process | Client owner | 52, 55, 70, 73 |
| LC-06 | Tax, revisions, warranty, support, cancellation, IP | Studio lead + Client owner | Contract. Acknowledged in `10`; checked in `73` |
| DG-01 … DG-12 | Doc gaps found by this suite (section 9) | Studio lead | Gated in `10` |

## 5. Human-only tasks
Agreement and quote, tax (LC-06), choosing the host and DB provider and creating accounts, production and staging credentials, DNS/domains, branch protection and reviewer assignment, supplying the authoritative limit source and representative listings, approving the disclaimer text and retention, legal review (section 10), restore-drill sign-off, client sign-off at M1/M2/M3, marking payments received. Agents never do these.

## 6. Operating the agent safely
Use a sandbox or dev container. No auto-accept for destructive commands. No production credentials and no real listing data in any session. Keep `.env*` out of agent context with `.cursorignore`. Read every file in each diff before committing. Record the tool and model in the PR description.

## 7. Working rules
One stage per chat for long stages. Commit after each green stage. Update `_state/PROGRESS.md`. In a new chat, run `92-resume-context.md`. For a defect use `90`. For any new request use `91` before any code.

## 8. Skipped prompts
- `30-integration-*`: no `INTEGRATION_CONTRACT*.md` exists and the docs state no outside provider (`docs/operations/DEPLOYMENT.md`, "Provider-specific readiness").
- `32-payments`: `PAYMENTS` = NO. Studio payments are outside the product.
- `34-llm-features`: `LLM` = NO. SCOPE excludes copy rewriting.
- `35-background-work`: `SCHEDULER` = NO and no worker process. ADR-004: synchronous, no queue. Retention purge is a one-off script in `39`.
- `36-realtime-or-live-updates`: `REALTIME` = NO.

## 9. Known doc gaps and standards conflicts
Doc gaps (gated in `10`):
- DG-01 Stack details missing: TypeScript, auth library, test runner, host. Prisma is only "proposed".
- DG-02 Limit storage conflict: "constants in the app" (`SCOPE.md`, `internal-files/delivery.md`) vs operator-approved `LimitSet`/`LimitRule` tables (`ARCHITECTURE.md`, ADR-002) vs `LIMIT_*` env vars (`DEPLOYMENT.md`).
- DG-03 Operator account provisioning, password reset and offboarding are not specified. ADR-003 forbids public signup.
- DG-04 "Worker/service" is a role but not a deployed or authenticated process. ADR-004 says all work is synchronous.
- DG-05 Re-check semantics: no revision/snapshot entity. `ListingCheck` has one `limitSetVersion`. Unique (check + keyword + limit version) conflicts with "editing preserves prior results". State after an edit is not named.
- DG-06 `KeywordResult.matchedField` is singular but a keyword can match several fields. `matchCount` scope not defined.
- DG-07 `PILOT_SPEC.md` F1 attributes title/bullet/keyword length and count limits to LC-03 (ASIN label). Keyword count and length limits have no source.
- DG-08 M1 gate mentions "provider sandbox success" but no provider exists.
- DG-09 Export: how the export ID is generated, whether re-export is allowed after `exported`, whether files are stored or streamed, whether PDF is in.
- DG-10 `EXPORT_RETENTION_DAYS` and `BACKUP_RETENTION_DAYS` exist but no deletion mechanism or scheduler is defined.
- DG-11 `AuditEntry` has no business scope, resource-ID format or rule for anonymous denied attempts.
- DG-12 Timestamp timezone in exports not stated.

Doc versus standards:
- Docs give no CSRF, login rate-limit, security-header or session detail. Baseline `§S1` applies (stricter).
- `DEPLOYMENT.md` incident runbook has no breach-intimation or 72-hour report steps. `71` adds them for counsel review (`§S3`).
- Docs sell no availability or response SLA. `§S12` targets are verification targets only.
- `LIMIT_SOURCE_URL` could tempt a fetch. `§S1` SSRF rule: display only, never fetched.
- `exportNumber` is human-readable. `§S6` wants opaque public IDs. Keep `exportNumber` as a label and use opaque IDs in URLs.

## 10. For the client's legal or compliance review
- Whether DPDP obligations apply to the operator login data and whether a login notice is needed. Dates (13 May 2027) to be confirmed.
- Retention, backup retention and erasure rules (LC-04) and breach-intimation steps in `71`.
- Export disclaimer wording: no claim of Amazon compliance, approval, ranking or SEO benefit.
- Use of Amazon's published limits as a stored snapshot and any Amazon terms that apply. Limit source must be re-checked against Amazon's current help page before the client relies on it (`SCOPE.md`).
- Processor list and contracts (host, database, storage, backup). Tax, IP, warranty (LC-06). Dependency licences versus the IP transfer terms.
