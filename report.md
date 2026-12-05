# ListingCheck — Build Report & Cursor IDE Continuation Guide

**Date:** 2026-12-04  
**Repository:** `page-listingcheck` (`main` branch, base commit `ad3c7a1`, engineering HEAD `d324852` + this report)  
**Release Gate Verdict:** **CONDITIONAL GO** — all engineering, test, review, local staging, restore-drill, and handover stages (`10`–`73`) are complete with **0 code/security blockers**; only human/client sign-off and external HTTPS hosting remain before M3 production go-live.  
**AI assistance recorded:** `Arena.ai Agent Mode`

---

## 1. Executive Snapshot

| Metric                                                                     | Value                                                                         |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Stages completed                                                           | **All 30 lifecycle stages (`10` → `73`)**                                     |
| Conventional Commits (`ad3c7a1..d324852`)                                  | **31 commits** (1 per green stage)                                            |
| Source files (`src/`)                                                      | **63 files** (Next.js `16.5.0` App Router, React `19.3.1`, TypeScript strict) |
| Next.js compiled routes                                                    | **22 routes** (14 API routes + 8 App Router pages/states)                     |
| Database tables (`prisma/schema.prisma`)                                   | **12 `business_id`-scoped tables**, composite FKs, reversible `down.sql`      |
| Scripts (`scripts/`)                                                       | **10 files** (3 operator/privacy CLIs + 5 CI guardrails + allowlist + README) |
| Test files (`tests/`)                                                      | **28 files** (24 test suites + 4 shared setup/fixture helpers)                |
| Automated tests executed                                                   | **104 / 104 passed** (`0` failed, `0` skipped, `595` assertions)              |
| Dependency audit (`npm audit` prod & all)                                  | **0 vulnerabilities** (`26/26` direct dependencies exact-pinned)              |
| Accessibility (`@axe-core/playwright`)                                     | **0 critical / 0 serious** WCAG 2.2 AA violations across all 6 screens        |
| Responsive layout (`375` / `768` / `1280px`)                               | **0px horizontal overflow** across all 18 route × viewport checks             |
| Backup & restore drill (`pg_dump`/`pg_restore`)                            | **`516 ms` RTO**, exact 11-table row parity, exact CSV SHA-256 match          |
| Protected files modified (`docs/*`, `internal-files/*`, `ai-prompts/*.md`) | **0 modified** (only 9 explicitly permitted new `docs/` files + `README.md`)  |

---

## 2. What We Built (Complete Summary)

### 2.1 Discovery, Specification Lock & Plan (`Stages 10–11`)

- Locked conservative pilot defaults in `ai-prompts/_state/SPEC-LOCK.md` (`LC-01`–`LC-06`, `DG-01`–`DG-12`) with all open client/commercial decisions explicitly tagged.
- Wrote architecture, dependency, and execution plan in `ai-prompts/_state/PLAN.md` and live tracker in `ai-prompts/_state/PROGRESS.md`.
- Locked choices:
  - Counting mode: NFC-normalized Unicode `code_points` (default) or `utf8_bytes`, provisional snapshot `SYNTH-2026.1` (`title=120`, `bullet_1..5=200`).
  - Keyword matching: literal, case-insensitive whole-phrase match (`"Present"` / `"Keyword not found"`).
  - ASIN field: optional, label-only text regex `^[A-Z0-9]{10}$` (never looked up against Amazon).
  - Export formats: formula-escaped RFC 4180 **CSV** + canonical **JSON** (PDF explicitly excluded).
  - Export storage: private local directory (`EXPORT_STORAGE_DIR` outside `public/`, `0700`/`0600`).

### 2.2 Application Scaffold & CI Guardrails (`Stages 12–13`)

- Next.js `16.5.0` (Turbopack), React `19.3.1`, TypeScript `5.9.3` (strict), ESLint `10.16.0`, Prettier `3.10.2`, Vitest `4.1.12`, Playwright `1.65.2`, `@axe-core/playwright` `4.10.2`.
- All **26 direct dependencies** exact-pinned (no `^`, `~`, or ranges).
- GitHub Actions CI workflow (`.github/workflows/ci.yml`) with **40-char commit-SHA-pinned actions** (`actions/checkout@v6.1.0`, `actions/setup-node@v6.4.0`), `.github/CODEOWNERS`, `.github/PULL_REQUEST_TEMPLATE.md`.
- Custom CI guardrail scripts (`scripts/ci/`):
  - `check-invisible-chars.mjs` (scans invisible/bidi Unicode chars; allowlists `tests/setup/unicode-fixtures.ts`).
  - `check-secrets.mjs` (scans high-risk secrets/credentials).
  - `check-test-integrity.mjs` (blocks `.skip`/`.only`/empty tests, counts assertions).
  - `check-protected-files.mjs` (protects existing `docs/*`, `internal-files/*`, `ai-prompts/*.md`).
  - `check-commit-msg.mjs` (enforces Conventional Commits).

### 2.3 Database Schema & Migrations (`Stage 14`)

- 12 models in `prisma/schema.prisma`, all tenant-scoped by `business_id` with composite foreign keys:
  - `businesses` (includes protected `biz_system_audit` sentinel workspace)
  - `operators`, `operator_sessions`
  - `limit_sets`, `limit_rules` (`CHECK limit_value BETWEEN 1 AND 5000`; partial unique index for at most 1 `approved` LimitSet per `business_id`; statuses `'draft' | 'approved' | 'superseded'`)
  - `listing_checks`, `keywords`
  - `check_runs`, `field_results`, `keyword_results` (**ADR-005** immutable snapshots preserving `title_snapshot`, `bullets_snapshot`, `asin_label_snapshot`, `keywords_snapshot`, `limit_set_version`, `limit_source`, `counting_rule`; unique `(listing_check_id, listing_version, limit_set_version)`)
  - `export_batches` (unique `(business_id, export_number)` & `(business_id, listing_check_id, export_id)`; `check_run_id` `ON DELETE RESTRICT`)
  - `audit_entries` (metadata-only, scalar allow-list)
- Reversible migration `prisma/migrations/20261204000001_init_listingcheck/{migration.sql,down.sql}` verified up → down → up on PostgreSQL `17.12`.
- Synthetic non-production seed `prisma/seed.ts` (`biz_synth_alpha_0001`, `biz_synth_bravo_0002`, `SYNTH-2026.1`, `chk_synth_alpha_0001..0003`, `chk_synth_bravo_0001`).

### 2.4 Security, Identity & Foundations (`Stages 15–16`)

- **Authentication & Sessions (`src/lib/identity/`):**
  - Argon2id (`memoryCost: 19456, timeCost: 2, parallelism: 1`).
  - No public signup; CLI provisioning (`scripts/create-operator.ts`) accepts passwords strictly via TTY/stdin (`--password` / `-p` flags rejected).
  - `iron-session` encrypted `HttpOnly` cookie (`lc_session`, 8h TTL) backed by DB SHA-256 `token_hash` checked in constant time (`timingSafeEqual`). Instant logout revocation.
  - Per-session CSRF token validated on every mutating route (`x-csrf-token`).
  - Default-deny guards (`requireOperator`), `WorkerActor` restricted to `read`/`count`/`match`, cross-business IDOR denied with uniform `404`, all denials written to `audit_entries`.
- **Foundations (`src/lib/foundations/` & `src/proxy.ts`):**
  - Zod fail-fast env parser (`env.ts`) that never echoes secret values on failure.
  - Redacting structured JSON logger (`logger.ts`) scrubbing copy, keywords, ASINs, emails, passwords, cookies, tokens, Bearer headers, and DSNs (`LC-X-LOG`).
  - In-memory sliding-window rate limiters (`loginRateLimiter`, `exportRateLimiter`).
  - 128 KiB request body size cap (`413 PAYLOAD_TOO_LARGE`) and null-byte rejection (`validation.ts`).
  - Security headers (`CSP`, `HSTS`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `X-DNS-Prefetch-Control: off`, `X-Frame-Options: DENY` in prod) + `x-request-id` injected by Next.js 16 `src/proxy.ts`.
  - UTC storage + `Asia/Kolkata` (`IST`) formatting (`time.ts`).
  - Health probes: `GET /api/health/live` and `GET /api/health/ready` (DB connectivity + 3s timeout).

### 2.5 Core Features (`Stages 20–23`, `33`, `38`, `39`)

- **F1 · Listing Draft Intake (`Stage 20`):** Save/edit title, 5 separate bullet slots (empty allowed), target keywords (case-insensitive deduplication), optional label-only `asinLabel` (`^[A-Z0-9]{10}$`). Zero silent truncation. Optimistic locking via `expectedVersion` (`409 STALE_VERSION`). Editing resets status to `draft`, bumps `version`, and preserves all prior `CheckRun` & `ExportBatch` snapshots.
- **F2 · Stored Limit Sets & Counting (`Stage 21`):** Shared client/server engine `src/lib/counting/engine.ts` (`TextEncoder` + `.normalize("NFC")`). Immutable versioned `LimitSet` CRUD + approval (`draft → approved`, prior `superseded`), display-only `https://` reference URL (never fetched).
- **F3 · Literal Keyword Matching & Check Runs (`Stage 22`):** Deterministic linear-time matcher (`src/lib/matching/engine.ts`) using literal `String.prototype.indexOf` + constant Unicode property regex `/[\p{L}\p{N}_]/u` — zero dynamic `RegExp`, zero ReDoS, no stemming/synonyms/SEO scoring. Atomic idempotent `runListingCheck` + explicit `markListingReviewed` (`checked → reviewed`).
- **F4 · Checklist Export & Private Storage (`Stages 23 & 33`):**
  - Allowed only from `reviewed` or `exported` (`draft`/`checked` → `409 ILLEGAL_TRANSITION`; non-`csv`/`json` → `422`).
  - Sequential, gap-free `EXP-YYYY-NNNN` allocated with PostgreSQL `pg_advisory_xact_lock`.
  - RFC 4180 CSV with leading/trailing whitespace quoting and spreadsheet formula neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`, `\n`). Canonical key-ordered JSON.
  - `PrivateDirExportStorage` (`0700` dir / `0600` file, opaque `<businessId>/<batchId>.(csv|json)` keys, atomic temp+rename write, path traversal/symlink/`public/` rejection, `purgeStaleTempFiles`).
  - Authenticated download (`GET /api/exports/[exportId]/download`) verifies SHA-256 checksum on read and returns `Content-Disposition: attachment`, `nosniff`, `private, no-store`, `x-export-sha256`.
  - Storage failures record `status: "failed"` (`STORAGE_WRITE_FAILED`) and leave the listing in `reviewed` for safe retry.
- **UI States & Accessibility (`Stage 38`):** Full operator UI (`/login`, `/listings` with `?status=` filter nav using `aria-current="page"`, `/listings/new`, `/listings/[id]`, `/limits`, `/audit`), plus `loading.tsx`, `listings/loading.tsx`, `error.tsx`, `not-found.tsx`, skip link, keyboard focus styles, neutral disclaimers, and paste-enabled password field.
- **Privacy, DPDP Hooks & Retention (`Stage 39`):**
  - `src/lib/retention/service.ts` + `scripts/retention-purge.ts` + `scripts/erase-operator.ts` (both default to `--dry-run`; require `--confirm-production` when `APP_ENV=production` or `NODE_ENV=production`).
  - Purge removes expired export files and `export_batches` **before** deleting `listing_checks` so `ON DELETE RESTRICT` is respected.
  - Workspace erasure removes copy, keywords, check runs, exports/files, limit sets, and sessions; pseudonymises operator `email`/`displayName`; deactivates account; blocks erasing `biz_system_audit`; retains metadata-only audit rows.
  - Authenticated operator access/portability API: `GET /api/privacy/export` (excludes `passwordHash`, `tokenHash`, `csrfToken`).
  - `docs/handover/DATA_INVENTORY.md`.

### 2.6 Testing, Reviews & Operations Drills (`Stages 50–73`)

- **Unit / Component / CI (`npm test`):** `10 files, 50/50 passed` (`3.87s`), incl. `gap-pass.test.ts`, `perf-smoke.test.ts`, `ui-states-a11y.test.tsx`, `guardrails.test.ts`.
- **Integration (`npm run test:integration`):** `12 files, 51/51 passed` (`15.57s`) on live PostgreSQL `17.12` with outbound network guard (`tests/setup/network-guard.ts`).
- **Playwright Chromium E2E & WCAG 2.2 AA (`npm run test:e2e`):** `2 files, 3/3 passed` (`19.90s`) against production `next start`:
  - Full operator workflow with real CSV file download, LimitSet `SYNTH-2026.2` re-check preserving `EXP-2026-0001`, audit check, Operator B denial, and `0` external network requests.
  - `axe-core` WCAG 2.2 AA across all 6 screens (`0` critical/serious) + `0px` horizontal overflow across `375px`, `768px`, `1280px`.
- **Reviews (`Stages 60–63`):** `REVIEW-60-SELF.md`, `REVIEW-61-SECURITY.md`, `REVIEW-62-INDEPENDENT.md`, `DEPENDENCY-AUDIT.md` (0 CVEs; 3 weak-copyleft `REVIEW` flags documented).
- **Local Staging & Isolated Restore Drill (`Stages 70–71`):**
  - Applied migration & synthetic seed to `listingcheck_staging`; verified health probes, security headers, full F1→F4 CSV export (`EXP-2026-0001`, SHA-256 `bd27a561ab2608f5e84dcb764d43df41975385ab61ed9a210a052b4a94ccfb45`), and `--dry-run` retention purge (`docs/operations/STAGING-RECORD.md`).
  - Executed `pg_dump --format=custom` + `tar` export backup and restored into fresh isolated DB `listingcheck_restore_drill` in **`516 ms`** with exact 11-table row parity and exact CSV SHA-256 match, then dropped the temporary DB (`docs/operations/RESTORE-DRILL.md`).
- **Handover & Gate Audit (`Stages 72–73`):** `docs/architecture/AS-BUILT.md`, `docs/handover/HANDOVER-PACK.md`, `docs/operations/RUNBOOK.md`, `docs/engineering/TEST_EVIDENCE.md`, updated `README.md`, and `ai-prompts/_state/RELEASE-GATE-AUDIT.md`.

---

## 3. Defects Found & Fixed Along the Way

| Commit    | Issue Caught                                                                                | Fix Applied                                                                                      |
| --------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `8d93352` | `Buffer` used in counting engine imported by `"use client"` component                       | Switched `src/lib/counting/engine.ts` to `TextEncoder`                                           |
| `4032688` | CSV cells with leading/trailing spaces needed RFC 4180 quoting                              | Updated `formatCsvCell` in `src/lib/export/formatter.ts`                                         |
| `98ec7e1` | `aria-pressed` on `<Link>` filter items triggers ARIA violation                             | Replaced with `aria-current="page"` + `.filter-btn-active`                                       |
| `3906a54` | Negative SAST scan flagged `db.$queryRawUnsafe("SELECT 1")` in readiness check              | Replaced with tagged template ``db.$queryRaw`SELECT 1` `` in `src/app/api/health/ready/route.ts` |
| `0e1dc38` | Concurrent same-`exportId` exports threw raw Prisma `P2002` while first batch was `pending` | Mapped collision to `AppError("CONFLICT", 409)` in `src/lib/export/service.ts`                   |
| `17445f5` | Playwright responsive test caught `4px` horizontal overflow on `/limits` at `375px`         | Added `min-width: 0`, `flex-wrap: wrap`, `overflow-wrap: anywhere` in `src/app/globals.css`      |
| `67ade34` | Self-review found 4 stale script paths in `package.json`                                    | Fixed `privacy:purge`, `privacy:erase`, `test:security`, `test:concurrency`                      |

---

## 4. What Is Remaining (Action List for Local Continuation)

### A. Mandatory Human / Client Blockers Before Production Go-Live (M3)

| Priority | Ref      | Task                                                                                                                                                                                                                                                                                                                                                                | Owner                  | Where to Record                                                       |
| -------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------- |
| **P0**   | `LC-01`  | Replace synthetic `SYNTH-2026.1` with client's **real Amazon category character limits**, counting rule (`code_points` vs `utf8_bytes`), source citation, effective date, and optional display-only reference URL                                                                                                                                                   | Client + Operator      | Enter via `/limits` UI; update `SPEC-LOCK.md`                         |
| **P0**   | `LC-04`  | Sign off final production retention windows (`EXPORT_RETENTION_DAYS`, `LISTING_RETENTION_DAYS`, `AUDIT_RETENTION_DAYS`, `BACKUP_RETENTION_DAYS`) and publish operator privacy notice (DPDP Act 2023 legal review)                                                                                                                                                   | Client + Legal counsel | `SPEC-LOCK.md`, `docs/handover/DATA_INVENTORY.md`                     |
| **P0**   | `LC-05`  | Validate at least **1 representative real (non-sensitive) listing** end-to-end (draft → check → review → CSV & JSON export) on external staging                                                                                                                                                                                                                     | Client / Operator      | `docs/engineering/TEST_EVIDENCE.md`                                   |
| **P0**   | `LC-06`  | Finalize commercial terms (provisional ₹30,000), IP/source license terms, weak-copyleft notice acceptance, and named acceptance signatory                                                                                                                                                                                                                           | Client + Delivery Lead | `ai-prompts/_state/RELEASE-GATE-AUDIT.md`                             |
| **P0**   | `OPS-01` | Provision **external HTTPS host** (TLS) + managed **PostgreSQL 17** (encrypted at rest); generate real `SESSION_SECRET` (`openssl rand -hex 32`); configure reverse proxy overwriting `X-Forwarded-For`; set `APP_ENV=production` & `ALLOW_PREVIEW_IFRAME=false`; provision real operator via `npm run operator:manage -- create` (**never** run `db:seed` in prod) | DevOps / Ops           | `docs/operations/STAGING-RECORD.md`                                   |
| **P0**   | `OPS-02` | Configure automated daily encrypted `pg_dump` + `EXPORT_STORAGE_DIR` backup and scheduled `npm run privacy:purge -- --apply --confirm-production`; run **1 isolated restore drill on the external host**                                                                                                                                                            | DevOps / Ops           | `docs/operations/RESTORE-DRILL.md`                                    |
| **P1**   | `REV-01` | Have a **separate human engineer** review the final diff/PR, open a downloaded CSV containing `=SUM(1,2)` / `+1` / `-1` / `@cmd` in desktop **Excel & LibreOffice Calc**, and perform a quick **screen-reader pass** (NVDA / VoiceOver)                                                                                                                             | Independent Reviewer   | `ai-prompts/_state/REVIEW-62-INDEPENDENT.md`, `RELEASE-GATE-AUDIT.md` |
| **P1**   | `GIT-01` | Push `main` (31+ commits) to remote GitHub repository, verify GitHub Actions CI passes green, and turn on branch protection + `CODEOWNERS` required reviews                                                                                                                                                                                                         | Maintainer             | GitHub repo settings                                                  |

### B. Optional Post-Pilot Technical Hardening (Non-Blocking)

These were intentionally recorded as Low/Info observations during Stages 61–62 and are great follow-up tasks in Cursor if desired:

1. **Fail-fast env validation at boot (`IR-06`):** Add a Next.js `src/instrumentation.ts` `register()` hook (or startup wrapper script) calling `getAppEnv()` so missing vars like `LIMIT_SOURCE_URL` fail immediately on `next start` instead of on the first authenticated request.
2. **Nonce-based CSP (`SEC-01`):** Generate a per-request CSP nonce in `src/proxy.ts` to remove `'unsafe-inline'` from `script-src` / `style-src`.
3. **Shared rate limiter (`SEC-02`):** Replace the in-memory `Map` in `src/lib/foundations/rate-limit.ts` with PostgreSQL or Redis **only if** scaling beyond 1 Node instance.
4. **Email-keyed login throttling (`SEC-03`):** Add normalized email address alongside client IP in `loginRateLimiter` to further harden against distributed credential stuffing.
5. **Cross-operator SSR HTTP status (`SEC-04`):** `GET /api/listings/[id]` already returns HTTP `404`; browser navigation to `/listings/[id]` streams `"Listing not available"` with HTTP `200` because of `loading.tsx`. Adjust only if strict SSR `404` status is required on the HTML document.
6. **Live npm metadata snapshot (`Stage 63`):** If corporate procurement asks for exact first-published dates and weekly download counts per package, run a quick script querying `registry.npmjs.org` and append to `ai-prompts/_state/DEPENDENCY-AUDIT.md`.

### C. Explicit Non-Goals (Out of Scope Without Change Request)

Do **not** add these casually — use `ai-prompts/91-change-request.md` first if scope changes:

- Amazon SP-API / Seller Central integration, OAuth, live ASIN lookups, or scraping.
- AI copywriting, SEO scoring, ranking predictions, stemming, synonyms, or translation.
- Claims such as `"compliant"`, `"approved by Amazon"`, `"will rank"`, or `"guaranteed indexing"`.
- PDF export, public self-signup, or multi-tenant billing.

---

## 5. How to Continue in Your Local Cursor IDE

### 5.1 Prerequisites

- **Node.js `20.19+` (`<21.0.0`)** — _do not accidentally switch to untested engines without re-checking native `argon2` bindings; Node 20 LTS (`v20.20.2`) is verified._
- **npm `10+`**
- **PostgreSQL `17`** running locally (create role `listingcheck` and DBs `listingcheck_dev` and `listingcheck_test`).

### 5.2 First-Time Local Setup Commands

```bash
# 1. Open the repository folder in Cursor
cd page-listingcheck

# 2. Check git author & branch
git status
git log --oneline -n 5

# 3. Install exact pinned dependencies
npm ci

# 4. Create local PostgreSQL role & databases (adjust for macOS/Linux/Docker)
psql -U postgres -v ON_ERROR_STOP=1 <<'SQL'
CREATE ROLE listingcheck WITH LOGIN PASSWORD 'local_dev_only_not_for_prod';
CREATE DATABASE listingcheck_dev OWNER listingcheck;
CREATE DATABASE listingcheck_test OWNER listingcheck;
CREATE DATABASE listingcheck_staging OWNER listingcheck;
SQL

# 5. Configure .env from .env.example
cp .env.example .env
# Update DATABASE_URL (pointing to listingcheck_dev), generate a 32+ char SESSION_SECRET,
# and keep LIMIT_SOURCE_URL set to a valid https:// display-only URL.

# 6. Generate Prisma client, apply migration, and seed synthetic dev data
npx prisma generate
npx prisma migrate deploy
npm run db:seed

# 7. Run the local dev server
npm run dev
# Visit http://localhost:3000/login
```

> **Synthetic seed accounts** (non-production only — passwords defined in `prisma/seed.ts`):
>
> - Workspace A: `operator-a@synth.example.invalid`
> - Workspace B: `operator-b@synth.example.invalid`

### 5.3 Full Local Verification Commands

```bash
export DATABASE_URL="postgresql://listingcheck:local_dev_only_not_for_prod@127.0.0.1:5432/listingcheck_test"
export NEXT_TELEMETRY_DISABLED=1

npx prisma migrate deploy          # once on listingcheck_test
npm run format:check
npm run typecheck
npm run lint
npm test                           # unit + component + CI guardrails (50 tests)
npm run test:integration           # real PostgreSQL tests (51 tests)
npm run test:security              # negative ASVS / CSRF / IDOR / log redaction suite
npm run test:concurrency           # race conditions / advisory lock / rollback suite
npm run build                      # Next.js production build (22 routes)
npm run audit                      # dependency vulnerability check

# Playwright E2E + axe-core WCAG 2.2 AA (install Chromium once first):
npx playwright install chromium
# Start built server on 127.0.0.1:3100 pointing to freshly seeded listingcheck_test, then:
E2E_BASE_URL=http://127.0.0.1:3100 npx playwright test
```

### 5.4 Important Traps & Conventions for Cursor

1. **Protected files:** Do **not** let Cursor edit original `docs/*` specification files, `internal-files/*`, or `ai-prompts/*.md`. Run `node scripts/ci/check-protected-files.mjs` before committing.
2. **Prisma pinned to `6.12.0`:** Upgrading Prisma to `>=6.13.0` pulls vulnerable `effect <=3.22.0` (`GHSA-7589-6fvf-x4pw`). Use `ai-prompts/93-dependency-update.md` for any bump.
3. **ESLint 10 peer warnings:** `eslint@10.16.0` logs harmless peer warnings with `eslint-config-next@16.5.0` during install; lint passes cleanly.
4. **Vitest config:** Uses `vitest.config.mts` (not `.ts`).
5. **Next.js 16 proxy:** Request middleware lives in `src/proxy.ts` (not `middleware.ts`).
6. **`check-test-integrity.mjs`:** Regex-scans raw test source for `.skip` / `.only` — never write those substrings verbatim even inside string fixtures (split string literals if testing the scanner itself).
7. **Composite FKs in Prisma:** For nested child models (`limitRule`, `fieldResult`, `keywordResult`), create the parent first then call `createMany` on the child table.
8. **Required env var `LIMIT_SOURCE_URL`:** Even though it is **never** fetched, `getAppEnv()` requires it to be a valid `https://` string. Always pass it when booting `next start`.
9. **Login rate limiter during repeated E2E runs:** `loginRateLimiter` allows 5 attempts per 15-min window per IP in memory; restart the E2E server between repeated local Playwright runs against `127.0.0.1`.
10. **Never put `node_modules`, `.next`, `.env`, or `storage/exports/` into Git.** Notice in Arena snapshots `.git/config`, `node_modules`, and PostgreSQL state are excluded when downloading/exporting files — re-run `npm ci` and `prisma migrate deploy` locally.

### 5.5 Ready-to-Paste Cursor Resume Prompt

Copy-paste this as your first prompt in Cursor Chat/Composer:

> Read `AGENTS.md`, `report.md`, `ai-prompts/_state/SPEC-LOCK.md`, `ai-prompts/_state/PROGRESS.md`, and `ai-prompts/_state/RELEASE-GATE-AUDIT.md`. All build, test, review, and local staging stages (10–73) are complete on `main` (`d324852`, 104/104 tests green, 0 CVEs). Keep all existing protected `docs/*`, `internal-files/*`, and `ai-prompts/*.md` untouched, keep Prisma pinned at `6.12.0` (avoiding `GHSA-7589-6fvf-x4pw`), and follow Conventional Commits. Follow the utility prompt `ai-prompts/90-bugfix.md` for fixes, `91-change-request.md` for scope changes, or `93-dependency-update.md` for dependency bumps. Help me work on: **[insert task, e.g., `IR-06 startup env check` / `external HTTPS deployment` / `real LC-01 limit set onboarding`]**.

---

## 6. Complete Git Commit History (`ad3c7a1..d324852`)

|   # | SHA       | Commit Message                                                               | Stage       |
| --: | --------- | ---------------------------------------------------------------------------- | ----------- |
|   1 | `c1dfd65` | `docs: add spec lock for listingcheck`                                       | 10          |
|   2 | `e7ba1b3` | `docs: add build plan for listingcheck`                                      | 11          |
|   3 | `abe6d27` | `build: scaffold next.js app with tooling`                                   | 12          |
|   4 | `d6037a2` | `ci: add guardrail workflow and checks`                                      | 13          |
|   5 | `4c7ed2b` | `feat(db): add versioned listing check schema`                               | 14          |
|   6 | `052e33c` | `feat(auth): add operator login and scoped authorization`                    | 15          |
|   7 | `82b9ad4` | `feat: add logging, errors and helpers`                                      | 16          |
|   8 | `7ccf894` | `feat(listing): add listing intake with validation`                          | 20          |
|   9 | `8d93352` | `feat(counting): add stored limit checks`                                    | 21          |
|  10 | `fdbee07` | `feat(matching): add literal keyword matching`                               | 22          |
|  11 | `4032688` | `feat(export): add versioned checklist export`                               | 23          |
|  12 | `968aa52` | `feat(export): harden private export storage and delivery`                   | 33          |
|  13 | `98ec7e1` | `feat(ui): add loading error 404 states and a11y checks`                     | 38          |
|  14 | `5e64339` | `feat(privacy): add retention purge erasure and data inventory`              | 39          |
|  15 | `c987c32` | `test(unit): close boundary and state machine gaps`                          | 50          |
|  16 | `10c53ec` | `test(integration): add full api lifecycle and network guard suite`          | 51          |
|  17 | `3906a54` | `test(security): add negative authz csrf injection and privacy tests`        | 53          |
|  18 | `0e1dc38` | `test(concurrency): add race idempotency and storage rollback tests`         | 54          |
|  19 | `925fdd6` | `test(perf): add linear-time anti-redos and serialization smoke test`        | 57          |
|  20 | `815ddc5` | `test(e2e): add playwright operator acceptance journey`                      | 52          |
|  21 | `17445f5` | `test(a11y): add axe-core wcag 2.2 aa and responsive checks`                 | 56          |
|  22 | `36b9cdf` | `docs(test): record test evidence register across LC-F1..LC-X-RET`           | 55 (pass 1) |
|  23 | `67ade34` | `chore(review): complete stage 60 self-review and fix npm scripts`           | 60          |
|  24 | `5ce3025` | `docs(review): record stage 61 security and privacy review`                  | 61          |
|  25 | `3673461` | `docs(review): record stage 62 independent cold-reader review`               | 62          |
|  26 | `862d20a` | `docs(review): add stage 63 supply-chain and license audit`                  | 63          |
|  27 | `66d008e` | `docs(ops): record stage 70 local staging deployment and smoke`              | 70          |
|  28 | `d4cb608` | `docs(ops): add operational runbook and isolated restore drill record`       | 71          |
|  29 | `487f7bf` | `docs(test): record LC-X-OPS staging and restore evidence in test register`  | 55 (pass 2) |
|  30 | `12b8e0d` | `docs(handover): add as-built architecture handover pack and updated readme` | 72          |
|  31 | `d324852` | `docs(release): complete stage 73 M3 release gate audit`                     | 73          |

---

## 7. Quick Key-Document Map

- **Start here:** `README.md`, `AGENTS.md`, `docs/README-DEV.md`
- **Architecture & ADR:** `docs/architecture/AS-BUILT.md`, `docs/architecture/adr/ADR-005-check-run-snapshots.md`
- **Test Evidence (17 acceptance cases):** `docs/engineering/TEST_EVIDENCE.md`
- **Handover & Privacy:** `docs/handover/HANDOVER-PACK.md`, `docs/handover/DATA_INVENTORY.md`
- **Operations & Drills:** `docs/operations/RUNBOOK.md`, `docs/operations/STAGING-RECORD.md`, `docs/operations/RESTORE-DRILL.md`
- **State, Reviews & Gate:** `ai-prompts/_state/{SPEC-LOCK,PLAN,PROGRESS,REVIEW-60-SELF,REVIEW-61-SECURITY,REVIEW-62-INDEPENDENT,DEPENDENCY-AUDIT,RELEASE-GATE-AUDIT}.md`
- **Utility Prompts (on demand):** `ai-prompts/{90-bugfix,91-change-request,92-resume-context,93-dependency-update}.md`
