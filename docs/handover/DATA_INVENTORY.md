# Data Inventory & Retention Register — ListingCheck

**Last updated:** 2026-12-04  
**Scope:** Single-operator ListingCheck pilot (Next.js + PostgreSQL + private `EXPORT_STORAGE_DIR`).  
**Legal review notice:** This file documents technical data flows, retention defaults, and erasure/access hooks implemented in code. Formal compliance determinations under India's Digital Personal Data Protection Act, 2023 (DPDP Act) or any other jurisdiction rest with qualified legal counsel and the client data fiduciary.

---

## 1. Data Elements Inventory

| Table / Store | Field(s) | Category | Contains PII? | Contains Listing / Keyword Copy? | Purpose | Protection | Default Retention (env) |
|---|---|---|---|---|---|---|---|
| `businesses` | `id`, `name`, `is_system` | Workspace identifier | Minimal (org name) | No | Single-operator tenancy boundary (`businessId` scope) | DB access control; composite FKs | Until erased |
| `operators` | `email`, `display_name` | Account identity | **Yes** (operator business email & name) | No | Operator sign-in & session display | TLS in transit; never logged in plain text | Until account erased (`scripts/erase-operator.ts`) |
| `operators` | `password_hash` | Credential secret | Sensitive secret | No | Password verification | Argon2id (`m=19456, t=2, p=1`); excluded from API & DPDP export | Until rotated or erased |
| `operator_sessions` | `token_hash`, `csrf_token`, `expires_at`, `revoked_at` | Auth session state | Indirect (links to operator) | No | Server-side revocable sessions (8h TTL) | SHA-256 `token_hash`; `iron-session` encrypted `HttpOnly` cookie | Purged once expired / revoked (`EXPORT_RETENTION_DAYS`) |
| `limit_sets`, `limit_rules` | `version`, `source`, `source_url`, `effective_date`, `counting_rule`, `limit_value` | Configuration snapshot | No | No | Client-approved character limits (display-only URL, never fetched) | Scoped by `businessId`; immutable versions | Until erased |
| `listing_checks` | `title`, `bullets[5]`, `asin_label` | Business draft copy | No (unless operator pastes personal data) | **Yes** | Draft Amazon listing text & label-only ASIN reference | Scoped by `businessId`; excluded from logs/URLs/errors/audit | `LISTING_RETENTION_DAYS` (default `90` env / `30` provisional lock) |
| `keywords` | `value`, `normalized_value`, `position` | Business draft copy | No | **Yes** | Target keyword list for literal matching | Scoped by `businessId`; excluded from logs/URLs/audit | Follows parent `listing_checks` cascade |
| `check_runs`, `field_results`, `keyword_results` | `title_snapshot`, `bullets_snapshot`, `asin_label_snapshot`, `keywords_snapshot`, counts, matches | Immutable check evidence | No | **Yes** | Reproducible historical results per `(listingVersion, limitSetVersion)` (ADR-005) | Scoped by `businessId`; excluded from logs/audit | Follows parent `listing_checks` cascade |
| `export_batches` (DB) + `EXPORT_STORAGE_DIR` (disk) | `export_number`, `file_key`, `checksum_sha256`, CSV/JSON bytes | Exported checklist artifact | No | **Yes** (inside private file) | Authenticated download of formula-escaped checklist | Private dir outside `public/` (`0700` dir / `0600` file), symlink-blocked, SHA-256 verified | `EXPORT_RETENTION_DAYS` (default `30` env / `7` provisional lock) |
| `audit_entries` | `actor_type`, `actor_id`, `action`, `resource`, `outcome`, `request_id`, scalar `metadata` | Security & operational log | Pseudonymous opaque IDs only | **No** (strict key allow-list) | Accountability for login, denials, checks, exports, purges, erasures | Append-only metadata; redaction enforced (`LC-X-LOG`) | `90` days (`--audit-days` flag) |
| PostgreSQL backups (`pg_dump`) | Full DB snapshot | Disaster recovery | **Yes** (snapshot copy) | **Yes** | Point-in-time recovery (`71-backup-restore-runbook.md`) | Encrypted at rest outside repo; restricted access | `BACKUP_RETENTION_DAYS` (default `7` days) |

---

## 2. Third-Party Transfers & External Calls

- **None.** ListingCheck does **not** connect to Amazon SP-API, Seller Central, third-party analytics, LLM APIs, payment processors, or email services (`LC-X-NOAMZ`).
- `LIMIT_SOURCE_URL` and `LimitSet.sourceUrl` are stored strictly as reference text and are never fetched by the server or browser.
- `asinLabel` is stored strictly as a regex-validated text label and is never looked up externally.

---

## 3. Data-Minimisation & Logging Controls (`LC-X-LOG`)

- Structured logger (`src/lib/foundations/logger.ts`) redacts all keys holding copy, keywords, ASINs, emails, passwords, cookies, or tokens, plus value-level patterns for Bearer tokens, DSNs, and emails.
- URL paths and query strings use opaque server-generated IDs (`chk_*`, `exp_*`, `lset_*`) — never listing titles, keywords, or ASINs.
- Error responses use safe codes (`src/lib/foundations/errors.ts`) without echoing raw request body text or stack traces.
- `AuditEntry.metadata` filters strictly through an allow-list of opaque IDs, version labels, and numeric counts (`src/lib/audit/repository.ts`).

---

## 4. Technical Hooks for Data-Principal Requests (DPDP)

| Right / Hook | Mechanism | Guardrails |
|---|---|---|
| **Access & Portability** | `GET /api/privacy/export` (authenticated operator only) | Scoped to caller's `businessId`; excludes `passwordHash`, `tokenHash`, `csrfToken`; records `privacy.access_export` audit entry. |
| **Retention Purge** | `npx tsx scripts/retention-purge.ts [--dry-run \| --apply] [--confirm-production]` | Defaults to `--dry-run` (zero writes/deletes). Removes expired export files from disk before DB delete. Requires `--confirm-production` when `APP_ENV=production` or `NODE_ENV=production`. |
| **Workspace Erasure** | `npx tsx scripts/erase-operator.ts --business-id <id> [--dry-run \| --apply] [--confirm-production]` | Defaults to `--dry-run`. Deletes private export files, `export_batches`, `listing_checks` (cascading keywords & runs), `limit_sets`, and sessions; pseudonymises `operator.email` and `display_name` and deactivates account; blocks erasing `biz_system_audit`; retains de-identified `audit_entries`. |
| **Correction / Account Deactivation** | `npx tsx scripts/create-operator.ts reset-password \| deactivate` | Password passed via TTY/stdin only (`--password` argv rejected). |

---

## 5. Pending Client Decisions

- Formal sign-off on exact production retention windows (`EXPORT_RETENTION_DAYS`, `LISTING_RETENTION_DAYS`, `AUDIT_RETENTION_DAYS`, `BACKUP_RETENTION_DAYS`) in `ai-prompts/_state/SPEC-LOCK.md` (`LC-04`).
- Publication of a client-approved privacy notice covering operator business email processing.
