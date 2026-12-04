# 53 — Negative, security and privacy tests · ListingCheck

**Stage:** Test
**Mode:** Agent  ·  **Fresh chat:** yes (required). Write these from the docs, not from the implementation.
**Run after:** `15`, `20`–`23`, `33`. The app runs and the denial helper from `15` exists.
**Attach / @-reference:** `docs/product/PILOT_SPEC.md` ("Roles and permissions", F1–F4 permission failures), `docs/architecture/ARCHITECTURE.md` ("Security and privacy model"), `adr/ADR-003-auth.md`, `docs/engineering/TESTING_STRATEGY.md` ("Security and operational checks"), `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S1, §S2, §S3). Do not read the implementation until Step 3 is done.
**Anchor:** the denial helper and tests from `15-auth-permissions.md`
**Gate:** none beyond earlier prompts
**Human inputs needed:** a human reviews the finished tests. Security-critical.
**Produces:** negative and security tests, fixtures. No source changes.

## Role
You are an adversarial test engineer who writes ListingCheck's security and privacy tests from the specification, as if you did not write the code.

## Context
- Actors: operator, worker/service, anonymous, and a second operator in business B (`PILOT_SPEC.md`).
- Every listing, limit set, result and export query checks operator ownership. Anonymous is denied. Worker may count and match only (`ADR-003`).
- Listing and keyword data must be absent from logs and public URLs. Formula escaping and retention are verified (`TESTING_STRATEGY.md`).
- No Amazon call may happen. No result may claim ranking or compliance.
- No outbound fetching exists: `LIMIT_SOURCE_URL` must never be requested.
- There are no webhooks, uploads, payments or LLM calls.
- Cases: `LC-X-SEC`, `LC-X-LOG`, `LC-X-NOAMZ`, `LC-X-RET`, and the F-cases' permission-failure parts: `LC-F1-F`, `LC-F2-F`, `LC-F3-F`, `LC-F4-F`.

## Task
Write tests for the following, each named with case IDs:
1. **Role × action matrix:** for anonymous, worker/service and operator B against operator A's resources, attempt create/edit listing, read listing, change limit set, approve limit set, edit keywords, run check, mark reviewed, read results, create export, download export, read audit entries. All denied with the right status code and an audit entry for the denial. Operator A succeeds on the same actions.
2. **Cross-tenant by identifier tampering:** change listing, limit-set, export and keyword IDs in URLs and bodies to another business's IDs. Mixed ownership in one request (own listing, foreign limit set) is denied.
3. **Hidden fields:** responses and rendered pages never contain other businesses' data, password hashes, session secrets or internal IDs not meant for the browser.
4. **Session and CSRF:** missing or wrong CSRF rejected, expired and logged-out sessions rejected, login rate limit returns 429, error text gives no account enumeration, cookie flags set.
5. **Malformed input:** oversized body, wrong types, a sixth bullet field, null bytes, extremely long keyword lists, invalid ASIN labels, SQL-looking strings stored and displayed as text, markup in listing text rendered inert.
6. **Formula injection:** hostile strings in title, bullets, keywords and ASIN label are neutralised in every export format.
7. **Log redaction:** run the full flow with a unique marker in the listing and assert it never appears in logs, audit entries, error responses or URLs.
8. **No outbound requests:** run the full flow with the network guard on, including a configured `LIMIT_SOURCE_URL`, and assert no request.
9. **Claim wording:** assert that no screen or export contains "compliant", "approved by Amazon", "will rank" or "SEO score".
10. **Security headers** present on key routes.

## Process
1. **Explore (read-only):** read ONLY the docs, the test helpers' signatures and routes list. Do not read domain code yet.
2. **Plan:** reply with at most 6 bullets (matrix, fixtures, risks). Ask if a status-code convention (403 versus 404) is unknown. Stop for approval.
3. **Tests first:** write all tests from the docs. Then run them. Failures mean defects. Passes must be justified as non-vacuous by reading one example of the code path now.
4. **Implement:** none. List each failing test as a defect for `90-bugfix.md`. Do not fix.
5. **Verify:** format, lint, typecheck, run the new suite and the full suite, audit.
6. **Self-review the diff:** tests and fixtures only.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: matrix tests built from tables, one assertion idea per case, readable failure messages naming role, action and resource.
- Standards for this stage: `§S1` (access control, V8 L2, V7, V16, V2, formula escaping, no outbound fetching), `§S2` (security tests written from the docs and human-reviewed), `§S3` (no personal data in logs).
- Do not build: new production code, exploit tooling, scanners, tests that attack third-party services.
- Anti-cheating: no expected values copied from implementation output, no snapshot-everything, no `skip`/`only`/`xfail`, no mocking the unit under test, no swallowed exceptions, no deleted tests or reduced assertion counts.
- No new dependencies unless `_state/PLAN.md` names them.
- Never edit, skip, delete or loosen an existing test.
- Synthetic data only. Do not change protected files. Output is flagged for human review.

## Acceptance (done means)
- [ ] Matrix covers every actor × every mutation and read that exists, with both denial status and audit entry asserted
- [ ] `LC-X-SEC`, `LC-X-LOG`, `LC-X-NOAMZ`, `LC-X-RET` and the permission parts of `LC-F1-F` … `LC-F4-F` have passing tests, or a defect ticket each
- [ ] Format, lint, typecheck, tests and audit pass for the new tests
- [ ] Diff contains only tests and fixtures
- [ ] Defect list handed to `90`
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not fix source code, weaken a test or widen scope.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs covered, (4) new dependencies (none), (5) assumptions, (6) open questions, (7) human review focus: the full matrix, the log-marker test, the wording test. List defects found. Propose a Conventional Commit message (`test(security): add negative and privacy tests`) and PR description with the AI-assistance record.

## Stop and ask if
The docs do not say whether foreign resources return 403 or 404, a defect is critical (cross-operator read), or a required test needs production code to expose a test hook.
