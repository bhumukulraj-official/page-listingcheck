# 01 — Agent rules · ListingCheck

Save this file into the built project root as `AGENTS.md` (and mirror it into `.cursor/rules/` if the tool uses it). It is always on. Stage prompts add to it and never relax it. Changing it is a protected-file change.

## Product and stack
- **ListingCheck** is a single-operator pre-upload checker for Amazon listing copy. The operator pastes a title, exactly five bullets, a keyword list and an optional ASIN label. The app counts characters against a client-approved stored limit set, shows literal keyword present/missing results and exports a checklist. It never calls Amazon, never rewrites copy, never claims compliance, ranking or SEO benefit.
- Stack (`docs/architecture/adr/ADR-001-stack.md`, `ADR-002-data.md`): one Next.js full-stack app with server-side domain modules, PostgreSQL, Node.js, npm and `package-lock.json`. Prisma is only "proposed" in `docs/operations/DEPLOYMENT.md`. TypeScript, test runner, auth library and host are not stated in the docs. They are recorded as approved assumptions in `_state/SPEC-LOCK.md` before use.
- Lifecycle: `draft → checked → reviewed → exported` (`docs/product/PILOT_SPEC.md`, "State and action rules").

## Doc map
| Need | Read |
|---|---|
| Feature behaviour F1–F4, roles, open decisions LC-01…LC-06 | `docs/product/PILOT_SPEC.md` |
| Scope fence, exclusions, milestones M1–M3 | `docs/product/SCOPE.md` |
| Modules, data model, invariants, security model | `docs/architecture/ARCHITECTURE.md`, `adr/ADR-001…004` |
| Acceptance cases, evidence register | `docs/engineering/TESTING_STRATEGY.md` |
| Env names, deploy order, backups, incidents | `docs/operations/DEPLOYMENT.md` |
| Handover evidence | `docs/handover/HANDOVER.md` |
| Long-form standards | `ai-prompts/02-STANDARDS.md` |
| Spec decisions, plan, progress | `ai-prompts/_state/SPEC-LOCK.md`, `PLAN.md`, `PROGRESS.md` |

## Commands
`[FILL AFTER 12-scaffold]` — use only commands found in `package.json` or config. Expected shape from `docs/operations/DEPLOYMENT.md`: `npm ci`, `npm test`, `npm run build`, `npm run start`, `npx prisma migrate deploy` (proposed). Add format, lint, typecheck, audit, integration and e2e commands once they exist. Never invent a command.

## Code quality
**Style and voice**
- Mirror the nearest existing code: same file, same module, the F1 golden example (`ai-prompts/20-feature-F1.md` output), then framework conventions.
- Use domain words: `listing`, `limitSet`, `limitRule`, `keyword`, `fieldResult`, `keywordResult`, `exportBatch`, `operator`. Avoid `data`, `item`, `manager`, `helper`, `utils`.
- Small functions, plain data. Counting, matching and state transitions are pure functions in domain modules. Route handlers and server actions stay thin: parse, authorize, call the domain, map the result.
- No abstraction for a single use. No interface with one implementation. No option nobody asked for.
- Handle errors where something can fail and you can act. No blanket try/catch, no catch-and-ignore. Messages are short and specific. Avoid `any`, casts and `!` unless a comment gives the reason.

**Comments**
- Comment only the non-obvious why, with a doc reference where useful, for example `// LC-F4: escape formula-leading cells`. No narration, banners, commented-out code, emojis, TODOs without an issue ID, or any mention of AI in code or comments.

**Change discipline**
- Small diffs, one concern per commit, no drive-by refactors. Conventional Commits 1.0.0 (`02-STANDARDS.md §S8`).
- No new dependency unless `_state/PLAN.md` names it. Verify first (`02-STANDARDS.md §S2`). Read the installed version's types. Do not invent APIs.
- Only synthetic listings, keywords and operators in code, fixtures, logs and seeds.

**Tests**
- Names state behaviour and embed the case ID, for example `LC-F3-F: labels a missing keyword "keyword not found" and never predicts ranking`.
- Arrange–act–assert. Real PostgreSQL for integration tests. Mock only the clock, randomness/ID source and the network boundary. Never mock the unit under test.
- Never edit, skip, delete or weaken a test. No `skip`, `only`, `xfail`. If a test looks wrong, stop and explain.

**Verification**
- Run the real formatter, linter, typecheck, tests and `npm audit` and report real output. Done means `02-STANDARDS.md §S9`.

**Escalation**
- Stop and ask on: an open decision (LC-01…LC-06) without an approved line in `_state/SPEC-LOCK.md`, a doc contradiction, a new dependency, anything outside scope, missing credentials, or any step touching production or real listing data.

## Do not build (hard fence, `docs/product/SCOPE.md`)
Amazon SP-API or any Amazon call, scraping, ASIN lookup or live validation, automatic listing upload or publish, copy rewriting or generation, ranking or SEO guarantee or prediction, keyword intelligence or volume data, stemming/synonyms/translation, A+ content, asset production, native mobile apps, multi-operator or client-sharing features, public links, enterprise multi-tenancy, data migration, queues or workers, payments, 24/7 support tooling, any LLM or model API.

## Security and privacy non-negotiables
- Every query and mutation checks operator ownership (`businessId`) on the server. Anonymous is denied everywhere except the login screen. The "worker/service" actor may count and match only. It cannot change limits or keywords, and cannot export.
- Listing text, keywords and ASIN labels never appear in logs, URLs, error messages, audit entries or analytics. Audit entries hold actor, action, resource ID, timestamp and outcome only.
- Secrets only from environment variables, validated at startup. `.env.example` has fake values. `.env*` stays out of agent context.
- Parameterised queries only. Spreadsheet-formula escaping on every exported cell where the format is spreadsheet-readable.
- Results always carry the limit source, version and effective date. Missing keyword means "keyword not found". No text says "compliant", "approved by Amazon" or "will rank".
- The app makes no outbound HTTP request to Amazon. `LIMIT_SOURCE_URL` is a display reference and is never fetched.

## Protected files (change only when the prompt's *Produces* line lists them)
`AGENTS.md`, `.cursor/rules/`, `.github/workflows/`, `Dockerfile` and compose files, `package.json` scripts (`postinstall`, `prepare`, `prebuild`), `package-lock.json` outside an approved dependency change, tsconfig/eslint/prettier/test config, `.env*` (except `.env.example` at scaffold), applied migrations under `prisma/migrations/`, existing tests (add only), everything under `docs/` and `internal-files/`.

## Verification report format
End every stage with: (1) files changed, (2) exact commands run and results, (3) case IDs now covered, (4) new dependencies (should be "none"), (5) assumptions, (6) open questions, (7) human review focus: security-critical files, tests added or changed, protected files touched. Then give one Conventional Commit message and a PR description (summary, case IDs, test plan, security/privacy impact, AI-assistance record with tool and model, "protected files changed: yes/no").
