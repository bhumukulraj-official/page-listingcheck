# SPEC-LOCK — ListingCheck

Status: **Draft lock with conservative defaults** (`2026-12-04`).
Every default below is marked `ASSUMPTION — needs owner approval` until the client owner or studio lead signs off. No Amazon limit value is invented or represented as authoritative; all numeric limit values in seeds and tests are synthetic placeholders (`SYNTH-*`).

## 1. Open-decision ledger

| ID | Decision / Question | Owner | Blocks | Status | Approved by | Date |
|---|---|---|---|---|---|---|
| LC-01 | Authoritative Amazon limit source, character/byte/locale counting rule, version format, and update owner | Client seller/agency + Studio lead | `14`, `16`, `20`, `21`, `22`, `70` | `ASSUMPTION — needs owner approval` | pending | 2026-12-04 |
| LC-02 | Keyword matching rule, locale, duplicate handling, and present/missing semantics | Client seller/agency | `14`, `20`, `22`, `23` | `ASSUMPTION — needs owner approval` | pending | 2026-12-04 |
| LC-03 | Optional ASIN label format and confirmation that it is label-only (never looked up) | Client seller/agency | `14`, `20` | `ASSUMPTION — needs owner approval` | pending | 2026-12-04 |
| LC-04 | Export format(s), fields, disclaimer wording, and retention days | Client seller/agency | `14`, `23`, `33`, `39` | `ASSUMPTION — needs owner approval` | pending | 2026-12-04 |
| LC-05 | Representative synthetic listings/keywords, named acceptance signatory, and limit-update process | Client owner | `52`, `55`, `70`, `73` | `OPEN` (synthetic fixtures used until supplied) | pending | 2026-12-04 |
| LC-06 | Tax treatment, revisions, warranty, support, cancellation, IP/licence transfer terms | Studio lead + Client owner | Commercial gate, `63`, `72`, `73` | `OPEN` (acknowledged; see §5) | pending | 2026-12-04 |
| DG-01 | Unspecified stack choices: TypeScript, ORM, auth/hashing library, validation library, test runners, host | Studio lead | `12`, `14`, `15` | `ASSUMPTION — needs owner approval` | pending | 2026-12-04 |
| DG-02 | Limit storage conflict (`SCOPE.md` constants vs `ARCHITECTURE.md` DB tables vs `DEPLOYMENT.md` env vars) | Studio lead | `12`, `14`, `21` | `ASSUMPTION — needs owner approval` | pending | 2026-12-04 |
| DG-03 | Operator account provisioning, password reset, and offboarding (no public signup per `ADR-003`) | Studio lead | `15`, `39`, `70` | `ASSUMPTION — needs owner approval` | pending | 2026-12-04 |
| DG-04 | Modelling of internal `worker/service` actor (ADR-004 requires synchronous execution, no queue) | Studio lead | `15`, `21`, `22` | `ASSUMPTION — needs owner approval` | pending | 2026-12-04 |
| DG-05 | Re-check snapshot semantics so editing preserves prior results and `KeywordResult` uniqueness holds | Studio lead | `14`, `20`, `22`, `23`, `54` | `ASSUMPTION — needs owner approval` | pending | 2026-12-04 |
| DG-06 | `KeywordResult.matchedField` plurality when a keyword matches multiple fields and `matchCount` scope | Studio lead | `14`, `22`, `23` | `ASSUMPTION — needs owner approval` | pending | 2026-12-04 |
| DG-07 | Hard intake validation bounds (title/bullet max input, keyword count/length) vs F2 stored rule limits | Studio lead | `14`, `20` | `ASSUMPTION — needs owner approval` | pending | 2026-12-04 |
| DG-08 | M1 gate wording mentions "provider sandbox success" although no external provider exists | Studio lead | `70`, `73` | `ASSUMPTION — needs owner approval` | pending | 2026-12-04 |
| DG-09 | Export ID generation, re-export rule after `exported`, stored vs streamed files, PDF inclusion | Studio lead + Client owner | `14`, `23`, `33`, `54` | `ASSUMPTION — needs owner approval` | pending | 2026-12-04 |
| DG-10 | Deletion mechanism for `EXPORT_RETENTION_DAYS` and `BACKUP_RETENTION_DAYS` without a scheduler | Studio lead | `39`, `71` | `ASSUMPTION — needs owner approval` | pending | 2026-12-04 |
| DG-11 | `AuditEntry` business scope, resource-ID format, and anonymous denied attempt scoping | Studio lead | `14`, `15`, `16` | `ASSUMPTION — needs owner approval` | pending | 2026-12-04 |
| DG-12 | Timestamp timezone displayed in UI and exports (`Asia/Kolkata` vs UTC) | Client seller/agency | `23`, `72` | `ASSUMPTION — needs owner approval` | pending | 2026-12-04 |

## 2. Conservative defaults (all `ASSUMPTION — needs owner approval`)

- **LC-01 (Counting rule & limit source)** — `ASSUMPTION — needs owner approval`:
  - Each `LimitSet` carries a `countingRule` of either `code_points` (Unicode scalar values counted via `Array.from(text.normalize('NFC')).length`, never UTF-16 `String.length`) or `utf8_bytes` (`Buffer.byteLength(text.normalize('NFC'), 'utf8')`).
  - Fields in `LimitRule`: `title`, `bullet_1`, `bullet_2`, `bullet_3`, `bullet_4`, `bullet_5` (all six rules required for a `LimitSet` to be approvable).
  - Authoritative Amazon limits are **not** invented from memory. Seeds and tests use obviously synthetic values (e.g. `SYNTH-2026.1`: `title = 120`, `bullet_1..5 = 200`, source `"SYNTHETIC-TEST-LIMITS — replace with client-approved Amazon help snapshot before production"`).
  - `LIMIT_SOURCE_URL` is display-only metadata and is never fetched.
  - Version strings match `^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$`.

- **LC-02 (Keyword matching, locale, duplicates, semantics)** — `ASSUMPTION — needs owner approval`:
  - Literal, case-insensitive substring match after Unicode NFC normalisation, whitespace collapse (`\s+` → single ASCII space, trimmed), and locale-aware lowercasing via `toLocaleLowerCase(locale)` using `KEYWORD_LOCALE` (default `en-US`, configurable per check/env, supporting `tr-TR` etc. explicitly in tests).
  - Phrases match as exact literal phrases (collapsed whitespace). No stemming, no lemmatisation, no synonyms, no translation, no fuzzy match.
  - Duplicate rule (`KEYWORD_DUPLICATE_RULE=merge`): duplicates merged by `normalizedValue`, keeping the first entered raw `value` and original insertion order.
  - Word-boundary option is **not** implied; literal case-insensitive substring match is tested explicitly, and tests verify non-stemming (`running` does not match `run` when searching for `running` inside `run fast`). Wait — clarify direction: searching keyword `"running"` in `"we run daily"` is `missing` (no stemming); searching keyword `"run"` in `"we running"` is prevented only by token-boundary matching, so let's evaluate token boundaries carefully!
    - Conservative choice for `LC-02`: **literal case-insensitive whole-phrase/token match** when checking alphabetic boundaries (`(?<![\p{L}\p{N}])` … `(?![\p{L}\p{N}])` using Unicode property escapes, avoiding `running` matching `run` in *either* direction!), counting non-overlapping occurrences per field. Exact punctuation tokens fall back cleanly if a keyword starts/ends with non-alphanumeric symbols.
  - Status labels: `"Present"` when total matches > 0; `"Keyword not found"` when total matches === 0. Never implies ranking or SEO outcome.

- **LC-03 (ASIN label)** — `ASSUMPTION — needs owner approval`:
  - Optional field. Trimmed and uppercased during validation; if non-empty, must match `ASIN_LABEL_PATTERN` (default `^[A-Z0-9]{10}$`).
  - Strictly `ASIN_LABEL_MODE=label_only`: stored as plain text label, never looked up against Amazon or any external URL.

- **LC-04 (Export format, fields, disclaimer, retention)** — `ASSUMPTION — needs owner approval`:
  - Approved formats: `csv` (primary, RFC 4180 quoted, spreadsheet-formula escaped on every cell starting with `=`, `+`, `-`, `@`, `\t`, `\r`, including after leading spaces) and `json` (canonical fixed key order). PDF is **excluded** unless the owner requests it via LC-04.
  - Fields included: `exportNumber`, `exportId`, `exportedAtIst`, `exportedAtUtc`, `listingId`, `asinLabel`, `limitSetVersion`, `limitSource`, `limitSourceUrl`, `limitEffectiveDate`, `countingRule`, `keywordLocale`, field rows (`field`, `label`, `count`, `limitValue`, `delta`, `status`), keyword rows (`keyword`, `normalizedKeyword`, `status`, `matchedFields`, `matchCount`, `perFieldCounts`), and `disclaimer`. (User-entered title/bullet text is optionally omitted or included? Include escaped excerpt/full field label + optional field text column as approved, escaping every cell derived from user text — specifically include `title`, `bullets`, `keywords`, `asinLabel` escaped in CSV per `23-feature-F4.md` Task item 2 so formula-escaping is exercised on all user-text cells.)
  - Proposed disclaimer text (`ASSUMPTION — needs owner approval`):
    `"Pre-upload checklist generated against a client-approved stored limit snapshot. Not connected to Amazon. Limits must be verified against Amazon's current Seller Central help documentation before relying on them. Literal keyword matching only; 'Keyword not found' is not a ranking or SEO prediction. This checklist makes no claim of Amazon compliance, approval, or listing performance."`
  - Retention defaults from env: `EXPORT_RETENTION_DAYS=30`, `BACKUP_RETENTION_DAYS=7`, `LISTING_RETENTION_DAYS=90`.

- **LC-05 (Fixtures, signatory, limit-update process)** — `OPEN` (synthetic defaults for build/test):
  - Synthetic fixture suite (`FIX-SYNTH-01` through `FIX-SYNTH-05`) used until client supplies representative listings.
  - Signatory: `OPEN — not supplied`.
  - Limit-update process: operator creates a new `LimitSet` version, fills all 6 field rules + source + effective date, clicks Approve (atomically superseding previous approved version), then re-checks affected listings.

- **DG-01 (Stack lock)** — `ASSUMPTION — needs owner approval`: see §6 below.

- **DG-02 (Limit storage)** — `ASSUMPTION — needs owner approval`:
  - Limits are stored in PostgreSQL (`LimitSet` + `LimitRule`). At most one `LimitSet` has `status = 'approved'` per `businessId` (enforced by a partial unique index).
  - Approved limit sets are immutable; updates create a new version row.
  - `LIMIT_*` environment variables configure default counting metadata and seed defaults only, never overriding an approved DB row silently.

- **DG-03 (Operator provisioning & auth errors)** — `ASSUMPTION — needs owner approval`:
  - No public signup, no self-service password reset page.
  - Provisioning, password reset, and deactivation run via one-off CLI script `scripts/create-operator.ts` reading password from TTY prompt or stdin (never CLI argv).
  - Denial status codes: `401` for anonymous API requests (`307` redirect to `/login` for anonymous browser page requests), `403` for authenticated `worker/service` forbidden actions or CSRF mismatch, `404` for cross-operator single-resource lookups/mutations (avoids leaking resource existence).

- **DG-04 (`worker/service` actor)** — `ASSUMPTION — needs owner approval`:
  - Internal domain-service actor type `{ kind: 'worker', businessId: string, capabilities: readonly ['read', 'count', 'match'] }` running synchronously in the Next.js server process. No separate daemon or queue (`ADR-004`). Domain functions check capabilities explicitly and reject limit edits, keyword edits, listing mutations, review marks, and exports by `worker`.

- **DG-05 (Immutable check-run snapshots & re-check state)** — `ASSUMPTION — needs owner approval`:
  - Introduce `CheckRun` table capturing an immutable snapshot per `(listingCheckId, listingVersion, limitSetId)` with `titleSnapshot`, `bulletsSnapshot` (5-element array checked in DB), `asinLabelSnapshot`, `keywordsSnapshot`, `limitSetVersion`, `limitSource`, `limitSourceUrl`, `limitEffectiveDate`, `countingRule`, `keywordLocale`, `idempotencyKey`.
  - `FieldResult`, `KeywordResult`, and `ExportBatch` reference `checkRunId` (and carry `listingCheckId`, `businessId`, `limitSetVersion`).
  - Unique constraints: `(checkRunId, keywordId, limitSetVersion)` and `(listingCheckId, listingVersion, limitSetVersion)` so re-running the same listing state + limit version is idempotent and yields zero duplicate rows, while editing the listing increments `ListingCheck.version` and resets `status` to `draft`, preserving every earlier `CheckRun`, `FieldResult`, `KeywordResult`, and `ExportBatch`.
  - When a new `LimitSet` is approved, existing `checked`/`reviewed`/`exported` listings whose latest `CheckRun.limitSetVersion` differs from the active approved `LimitSet.version` display a "Re-check required" banner and can be re-checked against the new version while keeping all prior runs and exports immutable.

- **DG-06 (`KeywordResult.matchedField` & `matchCount`)** — `ASSUMPTION — needs owner approval`:
  - Store `matchedField` (first matching field key, or `null` when missing — matching `ARCHITECTURE.md` naming), `matchedFields` (`text[]`, ordered list of all matching field keys e.g. `['title', 'bullet_2']`), `perFieldCounts` (deterministic JSON map `{ title: 1, bullet_2: 2 }`), and `matchCount` (integer sum of non-overlapping literal matches across title + 5 bullets).

- **DG-07 (Intake validation bounds vs F2 rule limits & empty bullets)** — `ASSUMPTION — needs owner approval`:
  - Empty bullets (`""`) are allowed within the 5 slots and count as `0` (`TESTING_STRATEGY.md` requires empty-bullet checks). Fewer or more than 5 bullet slots is strictly rejected.
  - Hard intake bounds (F1 rejects overlong inputs with field errors and never truncates):
    - `title`: required (1..500 units under active `countingRule`)
    - each `bullet_1..bullet_5`: optional (0..1000 units under active `countingRule`)
    - `keywords`: 0..100 unique normalised keywords; each raw keyword 1..100 code points after trim/collapse; null bytes rejected.
  - Stored `LimitRule.limitValue` (F2) evaluates whether saved fields are `"Within limit"` or `"Over limit by N"` (e.g. a 150-code-point title passes F1 intake and reports `"Over limit by 30"` against synthetic limit `120`).
  - Note: validators also accept an explicit `maxLength` override so both intake caps (`500`/`1000`) and strict limit-set bounds can be tested cleanly.

- **DG-08 (M1 gate "provider sandbox success")** — `ASSUMPTION — needs owner approval`:
  - Marked `N/A — no external provider exists` per `docs/operations/DEPLOYMENT.md` §"Provider-specific readiness".

- **DG-09 (Export ID, re-export, private file storage, PDF)** — `ASSUMPTION — needs owner approval`:
  - Caller supplies idempotency key `exportId` (`^[A-Za-z0-9_-]{8,64}$`). Server generates opaque public `id` (CSPRNG 24-char hex/base64url) used in URLs, plus unique human-readable `exportNumber` (`EXP-YYYYMMDD-NNNN`).
  - Re-export: same `(businessId, listingCheckId, exportId)` returns existing `ExportBatch` (or retries it if its status was `failed`). A new `exportId` on a `reviewed` or `exported` listing is allowed and creates a new immutable `ExportBatch` bound to the latest `CheckRun` (prior batches stay intact). Export from `draft` or `checked` is rejected with `409`.
  - Storage: private local directory configured by `EXPORT_STORAGE_DIR` (outside `public/`, restricted mode `0700` dirs / `0600` files) with opaque key `exports/<env>/<opaque-id>.<ext>`. Never derived from listing text.
  - PDF: out of scope unless owner approves in LC-04.

- **DG-10 (Retention deletion mechanism)** — `ASSUMPTION — needs owner approval`:
  - One-off CLI scripts (`scripts/purge-expired.ts`, `scripts/erase-operator-data.ts`) run manually or via client-managed cron. Dry-run by default; `--apply` required to delete; `--confirm-production` required when `NODE_ENV=production` or `APP_ENV=production`. No in-app scheduler or deletion HTTP endpoint.

- **DG-11 (`AuditEntry` scoping & format)** — `ASSUMPTION — needs owner approval`:
  - `AuditEntry.businessId` is `NOT NULL` referencing `Business(id)`. Anonymous denied requests write to a non-login system business row (`biz_system_audit`) that no operator can ever read (operator audit queries filter strictly by `operator.businessId`).
  - `resource` uses `<entityType>:<opaqueId>` (e.g. `listing:chk_...`, `limit_set:lset_...`, `export:exp_...`, `auth:session`). Never includes listing text, keywords, ASIN labels, emails, passwords, or session tokens.

- **DG-12 (Timezone in UI & exports)** — `ASSUMPTION — needs owner approval`:
  - Stored in PostgreSQL as `timestamptz` (UTC). Displayed in `Asia/Kolkata` (IST, `+05:30`) in the UI. Exports record both `Asia/Kolkata` formatted timestamp and UTC ISO-8601 timestamp.

- **Pilot performance smoke volume (`57`)** — `ASSUMPTION — needs owner approval`:
  - 250 `ListingCheck` rows, 500 `CheckRun` rows, 10,000 `KeywordResult` rows, 300 `ExportBatch` rows, 5 `LimitSet` versions for one business.

- **Default allowed-licence policy (`63`, pending LC-06)** — `ASSUMPTION — needs owner approval`:
  - Permissive OSI licences allowed by default: MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, 0BSD, CC0-1.0, Unlicense, BlueOak-1.0.0. Weak copyleft (MPL-2.0, LGPL) flagged `REVIEW` for counsel. Strong copyleft (GPL, AGPL) and source-available flagged `BLOCKER`.

- **README policy (`12` / `72`)** — `ASSUMPTION — needs owner approval`:
  - Keep existing planning links intact; add `docs/README-DEV.md` at scaffold (`12`) and expand `README.md` with verified run/test commands at handover (`72`).

## 3. Risk-flag confirmation and data classification

### Risk flags (`02-STANDARDS.md`)

| Flag | Value | Source | Notes for owner |
|---|---|---|---|
| `PERSONAL_DATA` | `YES` | `ADR-003`, `02-STANDARDS.md §S3` | Operator login identity only (email/username, password hash, session) |
| `PDF_OR_DOCX_EXPORT` | `OPEN` (default `NO`) | `PILOT_SPEC.md` LC-04 | Defaulting to CSV + JSON only |
| `MULTI_TENANT` | `NO` | `SCOPE.md`, `ADR-003` | Single operator; `businessId` still enforced on every table for isolation |
| `PAYMENTS` | `NO` | `SCOPE.md`, `00-PLAYBOOK.md §8` | Studio invoices are external to the product |
| `LLM` | `NO` | `SCOPE.md`, `README.md` | Copy is never rewritten or generated |
| `FILE_UPLOAD` | `NO` | `PILOT_SPEC.md` F1 | Paste-only text input; files are server-generated exports only |
| `EXTERNAL_FETCH` | `NO` | `ADR-001`, `DEPLOYMENT.md` | Zero outbound HTTP; `LIMIT_SOURCE_URL` is display-only |
| `INBOUND_WEBHOOK` | `NO` | `02-STANDARDS.md §S1` | None |
| `SCHEDULER` | `NO` | `ADR-004`, `00-PLAYBOOK.md §8` | One-off CLI scripts only |
| `REALTIME` | `NO` | `00-PLAYBOOK.md §8` | Synchronous request/response only |
| `MINORS` | `NO` | `02-STANDARDS.md §S3` | Confirm with owner: B2B adult operator only |
| `SENSITIVE_DATA` | `NO` | `02-STANDARDS.md §S3` | Confirm with owner: no health/finance/legal/hiring data in scope |
| `EXTERNAL_API_EXPOSED` | `NO` | `02-STANDARDS.md §S6` | Internal Next.js route handlers for same-origin UI only |

### Data classification

| Data kind | Classification | Contains personal data? | Logging / URL rule | Storage |
|---|---|---|---|---|
| Operator email, display label, Argon2id password hash | Confidential / Personal data | Yes (minimal staff identity) | Never log passwords, hashes, or tokens; avoid email in audit logs | PostgreSQL (`Operator`) |
| Operator session token hash & expiry | Secret / Security state | Indirect (links to operator) | Never log raw cookie/token or put in URL | PostgreSQL (`OperatorSession`) + `HttpOnly` cookie |
| Listing title, 5 bullets, optional ASIN label | Confidential business content | Not by design (may contain names) | Never in logs, URLs, error details, or `AuditEntry` | PostgreSQL (`ListingCheck`, `CheckRun`) |
| Keyword list & normalised keywords | Confidential business content | No | Never in logs, URLs, error details, or `AuditEntry` | PostgreSQL (`Keyword`, `CheckRun`) |
| Stored `LimitSet` / `LimitRule` metadata | Internal reference data | No | Version IDs may appear in logs/audit | PostgreSQL (`LimitSet`, `LimitRule`) |
| Generated CSV / JSON export files | Confidential business content | Not by design | Never log content; opaque filename (`exports/<env>/<id>.<ext>`) | Private `EXPORT_STORAGE_DIR` |
| `AuditEntry` (actor, action, resource ID, timestamp, outcome) | Internal security log | Actor ID only (opaque) | Safe IDs/codes only; zero listing text | PostgreSQL (`AuditEntry`) |

## 4. Questions for the owner (max 7)

1. **LC-01 (Limits & counting):** Please supply the authoritative Amazon help page URL, exact per-field limit values (title + 5 bullets), version label, update owner, and confirm `code_points` (NFC) vs `utf8_bytes`. *Default if silent:* per-limit-set toggle supporting both `code_points` and `utf8_bytes`, seeded with clearly synthetic limits (`120` / `200`).
2. **LC-02 (Keyword matching):** Confirm literal case-insensitive whole-phrase/token matching under `en-US`, duplicate merging by normalised value, and `"Keyword not found"` missing wording. *Default if silent:* whole-phrase/token Unicode case-insensitive match with `KEYWORD_LOCALE=en-US`, duplicates merged, `"Keyword not found"`.
3. **LC-04 (Export format & disclaimer):** Confirm whether CSV + JSON is sufficient (or if PDF is required), approve the proposed disclaimer text in §2, and confirm retention periods (`EXPORT_RETENTION_DAYS`, `BACKUP_RETENTION_DAYS`, listing retention). *Default if silent:* CSV (formula-escaped) + JSON stored privately in `EXPORT_STORAGE_DIR`, proposed disclaimer labelled pending approval, `30` / `7` / `90` days retention.
4. **LC-03 (ASIN label):** Confirm optional `^[A-Z0-9]{10}$` format as strictly label-only with no lookup. *Default if silent:* optional trimmed uppercase `^[A-Z0-9]{10}$`, label-only.
5. **LC-05 (Fixtures & acceptance signatory):** Supply 5 representative synthetic listings/keywords and name the M1/M2/M3 acceptance signatory. *Default if silent:* synthetic fixtures `FIX-SYNTH-01`..`05`; signatory left `OPEN`.
6. **DG-05 & DG-07 (Snapshots & intake caps):** Approve the immutable `CheckRun` snapshot entity (preserving prior results on edit) and the separation between F1 hard intake caps (`500` title / `1000` bullet / `100` keywords) and F2 stored rule limits. *Default if silent:* `CheckRun` snapshot entity + hard intake caps separated from F2 limits.
7. **S3 (DPDP confirmation) & LC-06 (Commercial terms):** Confirm `MINORS = NO` and `SENSITIVE_DATA = NO`, confirm whether counsel wants a login notice, and confirm tax, warranty, revision count, and IP/licence terms. *Default if silent:* `MINORS = NO`, `SENSITIVE_DATA = NO`, no consent screen, permissive OSI licence policy, LC-06 stays `OPEN`.

## 5. Commercial acknowledgement (LC-06)

- Provisional development budget: **₹30,000** (INR; 3,000,000 paise), bounded pilot MVP (`internal-files/quote-and-cost.md`, `docs/product/SCOPE.md`).
- Tax treatment, revision count, warranty length, post-handover support pricing, cancellation/refund terms, and IP transfer clauses remain **OPEN** (`LC-06`).
- No signed quote, contract, or payment exists. Any code produced prior to a signed scope is prepared by the studio as a bounded pilot build at its own risk and must not be marked delivered, accepted, or paid until the named signatory approves M1–M3.

## 6. Stack lock (`ASSUMPTION — needs owner approval`)

Versions are resolved live against npm at Stage `12` (`12-scaffold.md`), never taken from memory.

| Layer | Proposed choice | Status | Rationale |
|---|---|---|---|
| Runtime | Node.js 20 LTS (installed sandbox `v20.20.2`, `npm 10.8.2`) | `ASSUMPTION` | Matches `DEPLOYMENT.md` & `ADR-001` |
| Framework | Next.js (App Router) + React + TypeScript (`strict: true`) | `ASSUMPTION` | `ADR-001` specifies one Next.js full-stack app |
| Database | PostgreSQL 17 | Accepted (`ADR-002`) | Supports `timestamptz`, `text[]`, `CHECK` constraints, partial unique indexes, transactions |
| ORM / Migrations | `prisma` + `@prisma/client` (with SQL check constraints & partial indexes in migrations) | `ASSUMPTION` | Proposed in `DEPLOYMENT.md` |
| Password hashing | `argon2` (Argon2id) or `bcryptjs` fallback if native build blocked | `ASSUMPTION` | OWASP ASVS V6 / `02-STANDARDS.md §S1` |
| Sessions | Maintained server-side PostgreSQL session store + CSPRNG opaque cookie token (`HttpOnly`, `Secure` in prod, `SameSite=Lax`) with HMAC/SHA-256 hash & `iron-session` / server validation | `ASSUMPTION` | Instant server-side logout invalidation & session rotation (`ASVS V7`) |
| Validation | `zod` | `ASSUMPTION` | Shared allow-list schema validation client & server (`§S6`) |
| Formatting / Linting | `eslint`, `eslint-config-next`, `prettier` | `ASSUMPTION` | Standard Next.js tooling |
| Unit / Integration tests | `vitest` + `fast-check` (property-based) + `@testing-library/react` / `jsdom` | `ASSUMPTION` | Fast deterministic TS runner + real PostgreSQL integration |
| E2E / Accessibility | `playwright` + `@axe-core/playwright` | `ASSUMPTION` | Critical journeys J1–J3, WCAG 2.2 AA axe-core checks, mobile reflow |
| Staging / Prod Host | Client-owned Node.js + HTTPS host (undecided; local sandbox used for build verification) | `OPEN` | Human-only task (`00-PLAYBOOK.md §5`) |

*Note on ASVS V9/V10/V17:* Opaque server-side sessions are used (no self-contained JWTs, no OAuth/OIDC, no WebRTC), so ASVS V9, V10, and V17 are `N/A`.
