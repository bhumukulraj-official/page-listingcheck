# 15 — Auth and permissions · ListingCheck

**Stage:** Start
**Mode:** Plan then Agent  ·  **Fresh chat:** no (write the denial tests in a separate chat if you can, see Process step 3)
**Run after:** `14`. Schema with `businessId` on every table and two seeded businesses exist.
**Attach / @-reference:** `docs/architecture/adr/ADR-003-auth.md`, `docs/architecture/ARCHITECTURE.md` ("Security and privacy model"), `docs/product/PILOT_SPEC.md` ("Roles and permissions"), `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S1, §S2), `_state/SPEC-LOCK.md`, `_state/PLAN.md`
**Anchor:** none yet
**Gate:** DG-03 (operator provisioning, reset, offboarding) and DG-04 (how the worker/service actor is modelled) approved in `_state/SPEC-LOCK.md`. DG-01 (auth library) approved.
**Human inputs needed:** approval of the auth library after the verification report. Synthetic operator credentials for local use only.
**Produces:** login and logout, session handling, CSRF protection, login rate limit, authorization helpers, one-off `create-operator` script, denial-path tests. Auth module is security-critical: human review required.

## Role
You are a senior engineer adding single-operator authentication and server-side authorization to a Next.js + PostgreSQL app.

## Context
- One human role: operator. Anonymous has no access. Worker/service may count and match only. It cannot change limits or keywords, call Amazon or export (`PILOT_SPEC.md` "Roles and permissions", `ADR-003`).
- Every listing, limit set, result and export query checks operator ownership. No public links, no multi-user roles (`ADR-003` Consequences).
- Use one maintained operator authentication mechanism with secure sessions (`ADR-003`). Do not hand-roll sessions or password hashing.
- Audit records for limit changes, checks, exports and denied attempts (`ARCHITECTURE.md` "Security and privacy model"). Denied attempts include anonymous callers.
- The client owns operator offboarding (`ADR-003`).
- `AuditEntry` holds no listing text (`01-AGENT-RULES.md`).
- Session secret comes from `SESSION_SECRET` (`docs/operations/DEPLOYMENT.md`).

## Task
1. Operator login and logout. Password hashed with Argon2id (bcrypt only if the stack lacks it). Session rotated at login, invalidated server-side on logout. Cookies `HttpOnly`, `Secure`, `SameSite`. Login rate-limited. No account enumeration in error text. Password fields allow paste.
2. CSRF protection on every cookie-authenticated mutation.
3. An authorization layer: `requireOperator()` returns the operator and `businessId` or denies. Domain functions take the operator context explicitly and every repository query filters by `businessId`. Model the worker/service actor as a separate actor type with a capability whitelist (`count`, `match`, `read`), enforced inside the domain functions that change limits, keywords or exports.
4. A one-off `create-operator` script (no endpoint, no public signup, no reset page). It reads the password from an interactive prompt or stdin, never from argv.
5. Audit append helper used on login success and failure, logout and every denial.
6. Denial-path tests for every mutation that exists so far, and a shared test helper that later features reuse: for a given operation, run it as anonymous, as worker/service and as operator B against operator A's resource and assert denial and an audit entry.

## Process
1. **Explore (read-only):** read attached docs, the schema and the foundations. Check which auth library the owner approved.
2. **Plan:** reply with at most 6 bullets (library, session model, CSRF approach, authorization layer, script, risks). Ask if the library is not approved. Stop for approval.
3. **Tests first:** write failing tests from the docs, not from the implementation: anonymous gets 401 and a redirect to login, cross-business access gets 404 or 403 as decided in `_state/SPEC-LOCK.md`, worker cannot change limits or keywords or export, session is new after login, old session is dead after logout, CSRF-less POST rejected, login rate limit returns 429. Show them failing for the right reason. Do not write implementation code in this step.
4. **Implement:** the smallest change that passes.
5. **Verify:** run formatter, linter, typecheck, tests and `npm audit`.
6. **Self-review the diff:** list every file not in *Produces*.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: thin handlers, authorization in one place, no copy-pasted checks.
- Standards for this stage: `§S1` (V6, V7, V8 at L2; access control deny by default, session, CSRF, rate limit, Argon2id, CSPRNG), `§S2` (verify the auth library), `§S4` (login form labels, errors, paste allowed).
- Do not build: public signup, social login, OAuth, multi-user roles, password reset email, "share a result" links, API keys.
- No dependency unless `_state/PLAN.md` names it. Verify name, age, licence, maintainer.
- Never edit existing tests. Never log passwords, tokens or session IDs. Never put them in URLs.
- Use synthetic operators only. Hash parameters follow the library's current recommendation: look them up.
- Error messages are generic ("Invalid email or password").

## Acceptance (done means)
- [ ] Anonymous, worker/service and cross-business operator are denied on every existing mutation and read (`LC-X-SEC`, groundwork for `LC-F1-F`, `LC-F2-F`, `LC-F3-F`, `LC-F4-F`)
- [ ] Session rotation, logout, CSRF and rate limit tests pass
- [ ] Denial helper exists and is documented in a test file header
- [ ] Format, lint, typecheck, tests and audit pass
- [ ] Standards checks pass: no secrets in logs, cookies flagged, Argon2id used
- [ ] Diff contains only this stage's work
- [ ] No real credentials or personal data anywhere
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not keep looping, weaken a test or add a workaround.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs covered, (4) new dependencies with link, age and licence, (5) assumptions, (6) open questions, (7) human review focus: every file in the auth module, session config, CSRF, the denial tests, the create-operator script. Then propose a Conventional Commit message (`feat(auth): add operator login and scoped authorization`) and PR description with the AI-assistance record.

## Stop and ask if
The auth library is not approved, the owner wants more than one operator or a share link (change request, `91`), the denial status code (403 versus 404) is undecided, or the chosen library stores sessions somewhere the docs do not allow.
