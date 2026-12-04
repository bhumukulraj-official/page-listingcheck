# 16 — Cross-cutting foundations · ListingCheck

**Stage:** Start
**Mode:** Agent  ·  **Fresh chat:** no
**Run after:** `12`–`15`. This runs before any `20+` prompt.
**Attach / @-reference:** `docs/architecture/ARCHITECTURE.md`, `docs/operations/DEPLOYMENT.md` ("Environment separation", "Monitoring and cost control"), `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S1, §S5, §S6), `_state/PLAN.md`
**Anchor:** none yet
**Gate:** LC-01…LC-04 for the values and allowed values of the `LIMIT_*`, `KEYWORD_*`, `ASIN_LABEL_*`, `EXPORT_*` variables. The schema and helpers do not wait. Defaults come from `_state/SPEC-LOCK.md`.
**Human inputs needed:** none
**Produces:** shared modules under the foundations folder named in `_state/PLAN.md`: env schema extension, logger with redaction, request ID, error envelope, health endpoints, security headers, validation helpers, idempotency-key and version-guard helpers, clock and ID source, outbound-call guard, audit writer.

## Role
You are a senior engineer building the shared plumbing once so feature code stays thin.

## Context
- Logs are structured JSON with request ID. They never contain listing text, keywords, ASIN labels or session data (`docs/architecture/ARCHITECTURE.md` "Security and privacy model", `docs/engineering/TESTING_STRATEGY.md` "Security and operational checks").
- One error envelope `code`, `message`, optional `details`. Status codes 400/422, 401, 403, 404, 409, 429 (`02-STANDARDS.md §S6`).
- Idempotency: re-running the same listing + limit-set version creates no duplicate results. Export is idempotent by export ID (`PILOT_SPEC.md`).
- Stale writes return 409 (`ARCHITECTURE.md` "State flow and invariants").
- Observe limit-count/match errors, export failures, limit-version drift, database health and backup age. Alert payloads carry no listing text (`DEPLOYMENT.md` "Monitoring and cost control").
- No outbound HTTP to Amazon from any code path.
- Tests need an injectable clock and ID source (`02-STANDARDS.md §S7`).

## Task
Add, each with tests:
1. Environment schema covering every variable in `DEPLOYMENT.md`, fail-fast at startup, never echoing values.
2. Logger with a redaction list (`title`, `bullets`, `keywords`, `asinLabel`, `password`, `token`, `cookie`, `authorization`, `sessionSecret`, plus any field name the plan adds) and a request-ID middleware. A test logs a listing object and proves the output has no listing text.
3. Error envelope and a mapper from domain errors (validation, not found, forbidden, conflict, illegal transition, configuration incomplete) to status codes. Unknown errors become a generic 500 with the request ID.
4. Liveness and readiness endpoints. Readiness checks the database only and reveals nothing else.
5. Security headers: HSTS, CSP, `X-Content-Type-Options`, `Referrer-Policy`, frame restrictions. CORS off unless explicitly needed.
6. Validation helpers wrapping the approved schema library, with a rule that rejects instead of truncating.
7. Idempotency-key and version-guard helpers (compare-and-set on `version`, 409 on stale).
8. Clock and ID source interfaces with real and fixed implementations.
9. A test-setup network guard (extending `12`) that fails any outbound request, and a production-code guard that exposes no HTTP client to the domain layer. Evidence for `LC-X-NOAMZ`.
10. Audit writer (from `15`) wired into the error mapper for denials.

## Process
1. **Explore (read-only):** read the attached docs, `12`–`15` outputs and the nearest existing style.
2. **Plan:** reply with at most 6 bullets (modules, test list, redaction fields, risks). Ask if a gate affects defaults. Stop for approval.
3. **Tests first:** write failing tests per Task item. Show failure for the right reason.
4. **Implement:** the smallest change that passes.
5. **Verify:** format, lint, typecheck, tests, audit.
6. **Self-review the diff:** remove any helper not used by a test or a planned feature.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: plain functions, no DI framework, no abstraction without two real callers.
- Standards for this stage: `§S1` (headers, V16 logging, errors fail closed), `§S5` (env validation, JSON logs to stdout, health endpoints), `§S6` (error envelope, idempotency, version guard).
- Do not build: metrics platforms, tracing vendors, log shipping, feature flags, a job queue, an HTTP client for Amazon.
- No new dependency unless `_state/PLAN.md` names it.
- Never edit existing tests. Only synthetic values in tests.
- The logger test must use a synthetic listing containing a unique marker string, and assert that marker never appears in any captured output.
- Health endpoints return no version or configuration detail.

## Acceptance (done means)
- [ ] Startup fails with a clear message on bad env and echoes no value
- [ ] Logging a listing object leaves no listing text in output (`LC-X-LOG`)
- [ ] Error envelope used for every mapped error. 409 on stale version tested
- [ ] Headers present on every response (test)
- [ ] Outbound HTTP attempt fails the test run (`LC-X-NOAMZ`)
- [ ] Format, lint, typecheck, tests and audit pass
- [ ] Diff contains only this stage's work
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not keep looping, weaken a test or widen scope.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs covered, (4) new dependencies (should be none), (5) assumptions, (6) open questions, (7) human review focus: the redaction list, the error mapper, security headers. Then propose a Conventional Commit message (`feat: add logging, errors and helpers`) and PR description with the AI-assistance record.

## Stop and ask if
A helper needs a package not in the plan, LC-01…LC-04 would change an env variable's meaning, or a logging requirement cannot be met without storing listing text.
