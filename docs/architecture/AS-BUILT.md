# As-Built Architecture — ListingCheck

**Date:** 2026-12-04  
**Version:** `0.1.0` (single-operator bounded pilot)  
**AI assistance disclosure:** `Arena.ai Agent Mode`

---

## 1. System Overview & Boundaries
ListingCheck is a standalone, single-operator web application that lets a brand or marketplace operator paste draft Amazon listing copy (title + five bullet points), enter target keywords, attach an optional label-only ASIN reference, run deterministic character-length and literal keyword-presence checks against a client-approved stored limit-set snapshot, mark the check reviewed, and download a formula-escaped CSV or canonical JSON checklist.

### Explicit Non-Goals (Not Implemented by Design)
- **Zero Amazon connectivity:** No SP-API, no Seller Central credentials, no scraping, no ASIN lookup, no live fetching of `LIMIT_SOURCE_URL` (`LC-X-NOAMZ`).
- **Zero AI / NLP / ranking features:** No stemming, synonyms, translation, SEO scoring, copywriting, or compliance guarantees.
- **No public signup / multi-tenant billing:** Operator accounts are provisioned strictly via CLI (`scripts/create-operator.ts`).
- **No PDF export:** Export formats are locked to `csv` (RFC 4180, spreadsheet formula-escaped) and `json` (canonical key order) (`LC-04`).

---

## 2. Technology Stack (Exact Pinned Versions)
- **Runtime:** Node.js `20.19+ <21` (`v20.20.2` verified)
- **Framework:** Next.js `16.5.0` (App Router, Turbopack, `src/proxy.ts` middleware proxy) + React `19.3.1`
- **Database & ORM:** PostgreSQL `17.12` + Prisma `6.12.0` (`@prisma/client@6.12.0`, `pg@8.23.1`)
- **Validation:** Zod `4.6.7`
- **Auth & Crypto:** `argon2@0.45.2` (Argon2id `m=19456, t=2, p=1`), `iron-session@8.0.4` (encrypted `HttpOnly` cookie `lc_session`, 8h TTL), DB-backed SHA-256 `token_hash`
- **Export Storage:** Private local filesystem directory (`EXPORT_STORAGE_DIR`, `0700` dir / `0600` file, outside `public/`)
- **Testing:** Vitest `4.1.12`, `@testing-library/react@16.3.3`, Playwright `1.65.2` (Chromium), `@axe-core/playwright@4.10.2`

---

## 3. Domain & Module Layout (`src/`)

```text
src/
├── proxy.ts                         # Injects x-request-id & HTTP security headers
├── app/
│   ├── layout.tsx, globals.css      # Responsive accessible design system (375/768/1280px)
│   ├── loading.tsx, error.tsx, not-found.tsx
│   ├── login/page.tsx               # Operator sign-in (paste/password-manager enabled)
│   ├── listings/                    # Listing dashboard (?status= filter), /new, /[id] workspace
│   ├── limits/page.tsx              # Client-approved LimitSet snapshot manager
│   ├── audit/page.tsx               # Metadata-only append-only audit log viewer
│   └── api/
│       ├── auth/{login,logout,session}/route.ts
│       ├── health/{live,ready}/route.ts
│       ├── listings/route.ts, listings/[id]/route.ts
│       ├── listings/[id]/{check,review,export}/route.ts
│       ├── exports/[exportId]/download/route.ts
│       ├── limits/route.ts, limits/[id]/approve/route.ts
│       ├── audit/route.ts
│       └── privacy/export/route.ts  # DPDP operator data access/portability JSON export
├── components/
│   ├── AppShell.tsx, LoginForm.tsx
│   ├── ListingForm.tsx              # Shares counting/engine.ts for consistent live guidance
│   ├── ListingWorkspace.tsx         # Run check, review, export CSV/JSON, historical snapshots
│   └── LimitSetsManager.tsx         # Create draft limit set & approve (supersedes prior)
└── lib/
    ├── foundations/                 # env, clock, db, errors, rate-limit, logger, headers, validation, concurrency, time, http
    ├── identity/                    # types, password, session, csrf, authorize, service
    ├── audit/repository.ts          # Allow-listed scalar metadata audit log
    ├── listing/                     # schemas, repository, service (F1 intake, no truncation)
    ├── counting/engine.ts           # TextEncoder + NFC code_points / utf8_bytes (F2)
    ├── limits/service.ts            # Immutable versioned LimitSet CRUD & approval (F2)
    ├── matching/engine.ts           # Literal case-insensitive whole-phrase indexOf matcher (F3)
    ├── checks/service.ts            # Atomic idempotent CheckRun + markListingReviewed (F2/F3)
    ├── export/                      # formatter (CSV/JSON), storage (PrivateDirExportStorage), service (F4)
    └── retention/service.ts         # Dry-run/apply retention purge, workspace erasure, DPDP export
```

---

## 4. Database Schema Highlights (`prisma/schema.prisma`)
- **12 tables**, every tenant record scoped by `business_id` with **composite foreign keys** so cross-business references are structurally impossible at the database layer.
- `limit_sets`: partial unique index enforces **at most one `approved` LimitSet per `business_id`** (`status` ∈ `'draft' | 'approved' | 'superseded'`).
- `limit_rules`: `CHECK (limit_value BETWEEN 1 AND 5000)`.
- `check_runs` (**ADR-005**): immutable snapshot of `title_snapshot`, `bullets_snapshot`, `asin_label_snapshot`, `keywords_snapshot`, `limit_set_version`, `limit_source`, `counting_rule`; unique `(listing_check_id, listing_version, limit_set_version)`.
- `export_batches`: unique `(business_id, export_number)` (allocated gap-free via `pg_advisory_xact_lock`) and unique `(business_id, listing_check_id, export_id)`; `check_run_id` uses `ON DELETE RESTRICT`.
- `audit_entries`: metadata-only (`biz_system_audit` sentinel workspace protected from erasure).
- Reversibility: `prisma/migrations/20261204000001_init_listingcheck/` includes paired `down.sql` tested up→down→up.

---

## 5. Listing Lifecycle State Machine (`LC-X-ST`)
```text
  [create] ──► draft ──(run check)──► checked ──(mark reviewed)──► reviewed ──(export csv|json)──► exported
                 ▲                       │                            │                               │
                 └───────────────────────┴─────────(edit copy)────────┴───────────────────────────────┘
                   (increments version, preserves all prior CheckRun & ExportBatch snapshots)
```
- Additional `export` calls are allowed from `exported` (re-export CSV/JSON).
- Failed storage writes mark the `ExportBatch` as `failed` (`STORAGE_WRITE_FAILED`) and leave the listing safely in `reviewed` (`LC-F4-F`).
- Approving a new `LimitSet` leaves past `CheckRun`s intact and marks the listing ready for re-check (`LC-X-VER`).

---

## 6. Key Architecture Decisions & Deviations
- **ADR-005 (`docs/architecture/adr/ADR-005-check-run-snapshots.md`):** Introduced immutable `CheckRun` snapshots so editing a listing or updating a `LimitSet` never destroys or alters historical `FieldResult`, `KeywordResult`, or `ExportBatch` records.
- **Prisma `6.12.0` pin:** Avoids transitive `effect <=3.22.0` vulnerability (`GHSA-7589-6fvf-x4pw`) introduced in Prisma `>=6.13.0`.
- **Node 20 LTS pin (`>=20.19.0 <21.0.0`):** Matches sandbox/CI runtime (`v20.20.2`).
- **Next.js 16 `src/proxy.ts`:** Replaces legacy `middleware.ts` convention per Next.js 16 API.
