# Stage 61 — Security & Privacy Review (OWASP ASVS 5.0 + DPDP)

**Date:** 2026-12-04  
**Reviewed commit:** `36b9cdf` (+ `package.json` script alignment in Stage 60)  
**Reviewer:** `Arena.ai Agent Mode`

---

## 1. Threat Model & Control Matrix

| Threat / ASVS Area | Control Implemented | Source Location | Verification | Verdict |
|---|---|---|---|---|
| **V1/V2 Auth & Passwords** | Argon2id (`m=19456, t=2, p=1`), no public signup, CLI stdin/TTY provisioning forbidding `--password`/`-p` argv, paste/password-manager enabled (`type="password"`, no `onPaste` block), brute-force sliding-window rate limiter (`loginRateLimiter`) | `src/lib/identity/password.ts`, `scripts/create-operator.ts`, `src/app/api/auth/login/route.ts`, `src/components/LoginForm.tsx` | `tests/integration/auth-permissions.test.ts`, `tests/e2e/acceptance.spec.ts` | **PASS** |
| **V3 Session Management** | `iron-session` encrypted `HttpOnly` cookie (`lc_session`, 8h TTL), DB-backed SHA-256 `token_hash` (constant-time `timingSafeEqual`), instant revocation on logout & session expiration, `Secure` forced on HTTPS & `APP_ENV=production`, `SameSite=Lax` (or `None; Secure` only for non-prod preview iframe) | `src/lib/identity/session.ts`, `src/lib/identity/service.ts` | `tests/integration/auth-permissions.test.ts`, `tests/integration/api-lifecycle.test.ts` | **PASS** |
| **V4 Access Control / IDOR** | Default-deny guards (`requireOperator`), strict `businessId` scoping on every query & composite DB foreign keys, cross-operator reads/writes/approvals/downloads return uniform `404`, `WorkerActor` limited to `read`/`count`/`match` (denied `403` on mutations/exports), every denial audited | `src/lib/identity/authorize.ts`, `prisma/schema.prisma` | `tests/integration/security-privacy-negative.test.ts`, `tests/integration/auth-permissions.test.ts` | **PASS** |
| **V4 CSRF** | Per-session cryptographic `csrfToken` checked in constant time via `x-csrf-token` on every mutating endpoint (`POST`, `PATCH`) | `src/lib/identity/csrf.ts`, all mutating `route.ts` | `tests/integration/security-privacy-negative.test.ts` (8/8 mutating routes tested -> `403 CSRF_INVALID`) | **PASS** |
| **V5 Validation & Injection** | Strict Zod schemas, 128 KiB request body ceiling (`413`), null-byte rejection, parameterised Prisma queries (0 `$queryRawUnsafe`/`$executeRawUnsafe`), zero dynamic `RegExp` (anti-ReDoS literal `indexOf`), React auto-escaping (0 `dangerouslySetInnerHTML`) | `src/lib/foundations/validation.ts`, `src/lib/matching/engine.ts`, `src/lib/listing/schemas.ts` | `tests/integration/security-privacy-negative.test.ts`, `tests/unit/perf-smoke.test.ts` | **PASS** |
| **V12 File Storage & CSV Formula Injection** | `EXPORT_STORAGE_DIR` outside `public/` (`0700` dir / `0600` file), opaque key regex, `resolveSafeStoragePath` containment check, symlink rejection, atomic temp+rename writes, SHA-256 verification on download, `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, formula-prefix escaping (`=`, `+`, `-`, `@`, `\t`, `\r`, `\n`, leading whitespace) | `src/lib/export/storage.ts`, `src/lib/export/formatter.ts`, `src/app/api/exports/[exportId]/download/route.ts` | `tests/integration/export-storage.test.ts`, `tests/unit/export-formatter.test.ts` | **PASS** |
| **V7 Logging & Error Handling (`LC-X-LOG`)** | Key- and pattern-based redacting JSON logger; allow-listed scalar `AuditEntry.metadata`; opaque IDs in URLs; safe error envelopes without stack traces or raw input echo | `src/lib/foundations/logger.ts`, `src/lib/audit/repository.ts`, `src/lib/foundations/errors.ts` | `tests/unit/foundations.test.ts`, `tests/integration/security-privacy-negative.test.ts`, `tests/e2e/acceptance.spec.ts` | **PASS** |
| **V14 HTTP Security Headers** | CSP (`default-src 'self'`, `object-src 'none'`, `connect-src 'self'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'` in prod), HSTS (`max-age=63072000; includeSubDomains`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `X-Frame-Options: DENY` in prod | `src/lib/foundations/headers.ts`, `src/proxy.ts` | `tests/unit/foundations.test.ts` | **PASS (see note SEC-01)** |
| **V13 SSRF / External Calls (`LC-X-NOAMZ`)** | Zero outbound network calls; `sourceUrl` validated `https:` and rendered as display/reference text only; `asinLabel` stored as text only | All `src/` | `tests/setup/network-guard.ts`, `tests/integration/security-privacy-negative.test.ts`, `tests/e2e/acceptance.spec.ts` | **PASS** |
| **DPDP Privacy & Retention (`LC-X-RET`)** | Data inventory documented (`docs/handover/DATA_INVENTORY.md`); authenticated `GET /api/privacy/export` omits credential/session hashes; `retention-purge.ts` and `erase-operator.ts` default to `--dry-run` and require `--confirm-production` in prod; system audit sentinel protected | `src/lib/retention/service.ts`, `scripts/retention-purge.ts`, `scripts/erase-operator.ts`, `src/app/api/privacy/export/route.ts` | `tests/integration/privacy-retention.test.ts` | **PASS** |

---

## 2. Residual Low / Informational Observations (Non-Blocking for Pilot)

| ID | Severity | Finding | Current Mitigation / Follow-Up Recommendation |
|---|---|---|---|
| SEC-01 | Low | `Content-Security-Policy` includes `'unsafe-inline'` for `script-src` and `style-src` to allow Next.js 16 App Router inline bootstrap hydration scripts without per-request nonce plumbing. | Zero `dangerouslySetInnerHTML`, zero user-controlled script contexts, zero external origins (`'self'` only). Post-pilot hardening: introduce per-request nonce in `src/proxy.ts` with `strict-dynamic`. |
| SEC-02 | Low | `loginRateLimiter` and `exportRateLimiter` are in-memory (`Map`) sliding windows, appropriate for the single-instance single-operator pilot (`DG-01`), and reset on server restart. | Documented in `RUNBOOK.md`. If scaled past 1 replica behind a load balancer, back rate limiting with PostgreSQL or Redis. |
| SEC-03 | Low | `x-forwarded-for` is read for client IP rate-limiting; in an internet-facing deployment without a trusted reverse proxy stripping spoofed client headers, a caller could rotate `x-forwarded-for`. | Single-operator pilot should sit behind a single reverse proxy (Nginx/Caddy/platform edge) overwriting `X-Forwarded-For` (`RUNBOOK.md`). Login rate limit can additionally key by normalized email address in future releases. |
| SEC-04 | Info | In `src/app/listings/[id]/page.tsx`, cross-operator browser navigation renders `"Listing not available"` with HTTP `200` (streaming RSC shell under `loading.tsx`) while `GET /api/listings/[id]` returns HTTP `404`. | Zero data leakage verified by Playwright (`acceptance.spec.ts`); uniform message for both missing and cross-operator IDs prevents enumeration. |

**Critical / High findings open:** **0**.  
**Medium findings open:** **0**.
