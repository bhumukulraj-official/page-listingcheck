# Staging Deployment & Smoke Record — ListingCheck

**Date:** 2026-12-04T17:53:42Z (`2026-12-04 23:23:42 IST`)  
**Git commit deployed:** `862d20a` (production `next build`, 22 routes)  
**Scope:** Local staging drill against PostgreSQL `17.12` (`listingcheck_staging`) bound to `0.0.0.0:3000` (approved per session decision `staging_scope=local_staging_drill`).  
**External HTTPS hosting status:** **PENDING HUMAN-ONLY SIGN-OFF** — no external cloud/VPS credentials are present in the sandbox.

---

## 1. Environment Configuration (Secret Values Redacted)

| Variable | Configured Value / Status |
|---|---|
| `APP_ENV` | `staging` |
| `NODE_ENV` | `production` |
| `APP_ORIGIN` | `http://0.0.0.0:3000` (proxied preview host over HTTPS externally) |
| `DATABASE_URL` | `postgresql://listingcheck:[REDACTED]@127.0.0.1:5432/listingcheck_staging` |
| `SESSION_SECRET` | `[REDACTED — 48 chars, local staging drill only]` |
| `LIMIT_SOURCE_URL` | `https://example.invalid/synthetic-limits` (display-only, never fetched) |
| `EXPORT_STORAGE_DIR` | `/tmp/lc-staging-exports` (mode `0700`, outside `public/`) |
| `EXPORT_RETENTION_DAYS` | `30` (default) |
| `LISTING_RETENTION_DAYS` | `90` (default) |
| `BACKUP_RETENTION_DAYS` | `7` (default) |
| `ALLOW_PREVIEW_IFRAME` | `true` (non-production staging preview only; forced off when `APP_ENV=production`) |

---

## 2. Migration & Seed Execution

- `npx prisma migrate deploy` applied `20261204000001_init_listingcheck/migration.sql` cleanly (`exit 0`).
- `npx tsx prisma/seed.ts` inserted strictly synthetic fixtures (`Businesses A, B, and system audit scope`; `operator-a@synth.example.invalid`, `operator-b@synth.example.invalid`, `SYNTH-2026.1`).
- Server startup: `✓ Ready in 129ms` (`Next.js 16.5.0`, listening on `0.0.0.0:3000`).

---

## 3. Verbatim Smoke Check Results (`LC-X-OPS`)

| Check | Endpoint / Command | Observed Result | Status |
|---|---|---|---|
| Liveness | `GET /api/health/live` | `HTTP/1.1 200 OK`, `cache-control: no-store`, `x-request-id: req_3ad67411e0bf4bce842c` | **PASS** |
| Readiness | `GET /api/health/ready` | `HTTP/1.1 200 OK`, `cache-control: no-store`, `x-request-id: req_0c2f0c2a12624adaa115` | **PASS** |
| Security headers | Response headers on `/api/health/*` | `Content-Security-Policy`, `Strict-Transport-Security: max-age=63072000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `X-DNS-Prefetch-Control: off` | **PASS** |
| Anonymous denial | `GET /api/listings` (no cookie) | `HTTP 401` | **PASS** |
| Operator sign-in | `POST /api/auth/login` | `HTTP 200`, `HttpOnly` encrypted `lc_session` cookie issued, `csrfToken` length `43` | **PASS** |
| F1 Intake | `POST /api/listings` (synthetic bottle + formula cell `=1+2` + 3 keywords + `SYNTHSTG01`) | Created `chk_651b2b563f4adf3f8a1cba37` | **PASS** |
| F2/F3 Check | `POST /api/listings/chk_651b2b563f4adf3f8a1cba37/check` (`Idempotency-Key: staging_smoke_check_001`) | Created `run_c00bdba51887a6e2aae39f49` (`SYNTH-2026.1`, 6 field results, 3 keyword results) | **PASS** |
| Review gate | `POST /api/listings/chk_651b2b563f4adf3f8a1cba37/review` | Transitioned `checked → reviewed` | **PASS** |
| F4 Export CSV | `POST /api/listings/chk_651b2b563f4adf3f8a1cba37/export` (`Idempotency-Key: staging_smoke_export_001`) | Created `exp_e14b4c16d984fa1c389b985f` (`EXP-2026-0001`), SHA-256 `bd27a561ab2608f5e84dcb764d43df41975385ab61ed9a210a052b4a94ccfb45` | **PASS** |
| Download & integrity | `GET /api/exports/exp_e14b4c16d984fa1c389b985f/download` | `Content-Disposition: attachment; filename="listingcheck-EXP-2026-0001.csv"`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, `x-export-sha256` matched local `sha256sum` (`bd27a561...fb45`); formula cell escaped (`'=1+2 formula guard cell.`); missing keyword labelled `Keyword not found` | **PASS** |
| Retention dry-run | `npx tsx scripts/retention-purge.ts --dry-run` | `dryRun: true`, `0` records deleted (fresh records preserved) | **PASS** |
| Sign-out | `POST /api/auth/logout` | Session revoked cleanly | **PASS** |

---

## 4. Production Hosting Checklist (Human Action Required Before Go-Live)
1. Provision TLS-terminated external HTTPS host & managed PostgreSQL 17 instance with encrypted-at-rest volumes.
2. Generate high-entropy `SESSION_SECRET` (`openssl rand -hex 32`) outside git.
3. Set `APP_ENV=production`, `ALLOW_PREVIEW_IFRAME=false`, `APP_ORIGIN=https://<approved-domain>`, `LIMIT_SOURCE_URL=<client-approved-https-ref>`.
4. Configure reverse proxy to overwrite `X-Forwarded-For` from the connecting peer socket.
5. Run pre-start env validation: `npx tsx -e "import { getAppEnv } from './src/lib/foundations/env'; getAppEnv();"`.
6. Provision the real single operator account via interactive TTY/stdin (`npm run operator:manage create ...`). Do **not** run `prisma/seed.ts` in production.
7. Schedule daily encrypted `pg_dump` + `EXPORT_STORAGE_DIR` backup and scheduled `retention-purge.ts` per signed-off retention periods (`LC-04`).
