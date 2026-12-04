# 13 — CI and repo guardrails · ListingCheck

**Stage:** Start
**Mode:** Agent  ·  **Fresh chat:** yes
**Run after:** `12` committed. `package.json` scripts for lint, format check, typecheck, test, audit and build exist.
**Attach / @-reference:** `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S2, §S8), `package.json`, `_state/PLAN.md`, `docs/operations/DEPLOYMENT.md`
**Anchor:** none yet
**Gate:** none
**Human inputs needed:** the Git host and its CI product (the docs do not name one). Maintainer GitHub handles for CODEOWNERS. A human must enable branch protection.
**Produces:** CI workflow file(s), `CODEOWNERS`, PR template, scripts under `scripts/ci/` for the custom checks, commit-message check config. These are protected files by nature and are created here by design.

## Role
You are a senior engineer building machine-enforced guardrails for a Next.js + PostgreSQL pilot repo that AI agents will edit.

## Context
- Standards to enforce in CI: format, lint, typecheck, tests, `npm audit`, secret scan, invisible-character scan, test-deletion check, protected-file check (`02-STANDARDS.md §S2`).
- The product counts characters, so a hidden zero-width character in source or fixtures can silently change a count. The invisible-character scan is a product-integrity control, not only a hygiene one.
- Protected files are listed in `01-AGENT-RULES.md`. A PR touching them needs a CODEOWNERS review.
- Install with `npm ci`. The docs' commands are `npm test` and `npm run build` (`docs/operations/DEPLOYMENT.md` step 1).
- Conventional Commits 1.0.0 and PR template fields (`02-STANDARDS.md §S8`).
- Integration tests need a real PostgreSQL service in CI.
- No Amazon credentials or secrets exist for CI. The only secrets are test-only values.

## Task
1. Write one CI workflow that runs on pull requests and on the default branch: install from lockfile, format check, lint, typecheck, unit tests, integration tests with a PostgreSQL service, build, `npm audit` at the agreed severity threshold, secret scan, invisible-character scan over changed files (U+202A–U+202E, U+2066–U+2069, U+200B–U+200D, U+FEFF, with an allow-list file for named Unicode fixtures), test-deletion check (fails if tests or assertion counts shrink, or `skip`/`only`/`xfail` is added), protected-file check, Conventional Commits check on PR title.
2. Pin every third-party action by full commit SHA. Set `permissions: contents: read` at workflow level and widen per job only when required. Never download and execute remote scripts.
3. Add `CODEOWNERS` covering the protected files, `docs/`, `internal-files/`, migrations and the auth and export modules.
4. Add a PR template: summary, case IDs, test plan, security and privacy impact, AI-assistance record (tool and model), "protected files changed: yes/no".
5. Write `scripts/ci/README.md` listing what CI cannot do and a human must: branch protection, required reviewers, secret-scan alerting.

## Process
1. **Explore (read-only):** read `package.json`, the test setup and the attached docs. Look up each action's current release and resolve it to its full commit SHA from the official repository.
2. **Plan:** reply with at most 6 bullets (jobs, checks, thresholds, SHA sources, human tasks). Ask about the CI host if unknown. Stop for approval.
3. **Tests first:** for each custom script (invisible-character scan, test-deletion check, protected-file check) write fixtures that must fail it and fixtures that must pass. Show failure before the script exists.
4. **Implement:** the smallest scripts that pass those tests.
5. **Verify:** run every script locally against the fixtures. Run the full local equivalent of CI. Fix until green.
6. **Self-review the diff:** list every file not in *Produces*.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: small scripts, no heavy frameworks, readable names.
- Standards for this stage: `§S2` CI hygiene (SHA pins, least privilege, no remote script runs, invisible-character scan, test integrity), `§S8` (commit and PR rules).
- Do not build: deployment jobs to production, release automation, anything holding production credentials, notifications to external services.
- No new dependencies beyond `_state/PLAN.md`. Prefer shell or the Node standard library for the scans.
- Never edit existing tests. Do not loosen lint or TS config.
- Workflow files are untrusted-input surfaces: never interpolate PR titles or branch names into shell commands unquoted.
- The CI database is disposable and holds synthetic data only.

## Acceptance (done means)
- [ ] CI runs all checks listed in Task item 1 against a sample PR
- [ ] Each custom script has a failing and a passing fixture test
- [ ] All actions pinned by SHA with a comment naming the version
- [ ] `permissions` least privilege. No `pull_request_target`
- [ ] CODEOWNERS and PR template present
- [ ] Format, lint, typecheck, tests and audit pass locally
- [ ] Diff contains only this stage's work
- [ ] The human-only list (branch protection, reviewers) is written
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not keep looping, weaken a test or widen scope.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs covered (none), (4) new dependencies (should be none), (5) assumptions, (6) open questions, (7) human review focus: every workflow file, the SHA sources, CODEOWNERS. Then propose a Conventional Commit message (`ci: add guardrail workflow and checks`) and PR description with the AI-assistance record.

## Stop and ask if
The Git host is unknown, a needed action cannot be pinned by SHA from an official source, a check would need a secret, or the audit threshold is undecided.
