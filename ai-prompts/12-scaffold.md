# 12 — Scaffold and tooling · ListingCheck

**Stage:** Start
**Mode:** Agent  ·  **Fresh chat:** yes
**Run after:** `11` approved. `_state/PLAN.md` and `_state/SPEC-LOCK.md` exist (stack lock section filled).
**Attach / @-reference:** `docs/architecture/ARCHITECTURE.md`, `adr/ADR-001-stack.md`, `docs/operations/DEPLOYMENT.md` ("Environment separation", "Proposed commands"), `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S1, §S2, §S5, §S13), `_state/SPEC-LOCK.md`, `_state/PLAN.md`
**Anchor:** none yet
**Gate:** DG-01 (stack choices) and DG-02 (limit storage) approved in `_state/SPEC-LOCK.md`. LC-06 acknowledged.
**Human inputs needed:** approval of exact dependency versions found today. Node.js LTS available on the dev machine.
**Produces:** project skeleton, `package.json`, `package-lock.json`, strict TypeScript config (if approved), formatter, linter, test runners, `.env.example`, env schema module, `.cursorignore`, `.gitignore` additions, `README.md` (replacing the planning README only if SPEC-LOCK says so, otherwise a new `docs/README-DEV.md`). Protected files created here by design: `AGENTS.md` (copy of `01-AGENT-RULES.md`), lint/format/TS config, lockfile. First commit.

## Role
You are a senior engineer setting up a Next.js + PostgreSQL project so that style and safety are enforced by tools.

## Context
- One Next.js full-stack app, PostgreSQL, Node.js, npm, lockfile committed (`adr/ADR-001-stack.md`, `docs/operations/DEPLOYMENT.md` step 1). Prisma is proposed. Use it only if `_state/PLAN.md` approves.
- Proposed config names in `DEPLOYMENT.md` "Environment separation": `APP_ORIGIN`, `DATABASE_URL`, `SESSION_SECRET`, `LIMIT_SET_VERSION`, `LIMIT_SOURCE_URL`, `LIMIT_COUNTING_MODE`, `LIMIT_LOCALE`, `KEYWORD_MATCH_MODE`, `KEYWORD_LOCALE`, `KEYWORD_DUPLICATE_RULE`, `ASIN_LABEL_MODE=label_only`, `ASIN_LABEL_PATTERN`, `EXPORT_FORMAT`, `EXPORT_FIELDS`, `EXPORT_STORAGE_DIR` or `EXPORT_BUCKET`, `EXPORT_RETENTION_DAYS`, `BACKUP_RETENTION_DAYS`, `LOG_LEVEL`. Final names are set here and mirrored into `.env.example`.
- Separate synthetic dev, staging and production databases and export prefixes (`DEPLOYMENT.md`).
- `LIMIT_SOURCE_URL` is display-only and never fetched (`01-AGENT-RULES.md`).
- Commands `npm ci`, `npm test`, `npm run build`, `npm run start` must exist (`DEPLOYMENT.md`).
- Stateless processes, graceful shutdown, logs to stdout (`02-STANDARDS.md §S5`).

## Task
Create a working, empty-feature skeleton:
1. Look up the current stable or LTS versions of Node.js, Next.js and each approved package today. Pin them. Do not use versions from memory.
2. Initialise the app with strict typecheck, formatter, linter, unit test runner, integration test setup against a disposable PostgreSQL (container or schema), e2e runner, and a network guard that fails any test making an outbound HTTP call.
3. Add scripts: `dev`, `build`, `start`, `test`, `test:integration`, `test:e2e`, `lint`, `format:check`, `typecheck`, `audit`. Use whichever names the stack idiom uses and write them into the README.
4. Add an env schema (validated at startup, fail fast) and `.env.example` with fake values only.
5. Add `.cursorignore` listing `.env*` (except `.env.example`), key files and any export storage directory.
6. Add `AGENTS.md` from `01-AGENT-RULES.md`, filling in the `[FILL AFTER 12-scaffold]` command lines.
7. Add a README with only real commands: install, run, test, lint, migrate.
8. Make the first commit.

## Process
1. **Explore (read-only):** read attached docs and the repo tree. If source already exists, switch to existing-code mode and record its lint config and conventions instead of replacing them.
2. **Plan:** reply with at most 6 bullets (versions found, dependency list, scripts, test setup, risks). Ask if anything not in `_state/PLAN.md` is needed. Stop for approval.
3. **Tests first:** add one smoke test that asserts the env schema rejects a missing `DATABASE_URL` and one that the network guard fails on an outbound request. Show them failing before the implementation exists.
4. **Implement:** the smallest skeleton that passes.
5. **Verify:** run install from the lockfile, format check, lint, typecheck, tests, build and audit. Fix until green.
6. **Self-review the diff:** list every file not in *Produces*.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: one lockfile, no unused config, no sample code beyond the smoke tests.
- Standards for this stage: `§S1` (no secrets in repo, client-exposed env prefix holds non-secrets only), `§S2` (verify each package, run audit), `§S5` (env validated at startup, scripts real), `§S13` (README real commands only).
- Do not build: any feature, any Amazon client, any queue, any model client, any payment code.
- No dependency outside `_state/PLAN.md`. For each addition record name, registry link, age, licence, reason. Stop and ask if age is under 30 days or the licence is unclear.
- Never edit existing tests, `docs/` or `internal-files/`. No `postinstall`/`prepare` script that downloads or runs remote code.
- Create no real secrets. `SESSION_SECRET` in `.env.example` is a fake placeholder.
- No analytics or telemetry packages.

## Acceptance (done means)
- [ ] Fresh clone runs the install, test, lint, typecheck and build commands successfully
- [ ] Env schema rejects missing or malformed values with a clear message (covers `LC-X-LOG` groundwork: no value echoed)
- [ ] Network guard test exists (groundwork for `LC-X-NOAMZ`)
- [ ] Format, lint, typecheck, tests and `npm audit` pass (commands taken from `package.json`)
- [ ] Standards checks pass: `.env.example` has fake values only, `.cursorignore` present, versions pinned
- [ ] Diff contains only this stage's work
- [ ] No secrets or real listing data anywhere
- [ ] `AGENTS.md` has real commands filled in. `_state/PROGRESS.md` updated

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not keep looping, weaken a test, widen scope or add a workaround.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs covered (none yet), (4) new dependencies with registry link, age and licence, (5) assumptions, (6) open questions, (7) human review focus: `package.json` scripts, lockfile, env schema, `.cursorignore`, `AGENTS.md`. Then propose a Conventional Commit message (`build: scaffold next.js app with tooling`) and PR description with the AI-assistance record.

## Stop and ask if
A needed package is not in `_state/PLAN.md`, a package is under 30 days old or has an unclear licence, the owner has not approved DG-01, or a step requires a hosted database or real credentials.
