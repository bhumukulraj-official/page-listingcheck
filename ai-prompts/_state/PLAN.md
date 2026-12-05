# PLAN — ListingCheck

Status: **Approved for pilot build with conservative defaults** (`2026-12-04`).
Every stack choice, dependency, module, slice, and acceptance-case mapping conforms to `docs/product/PILOT_SPEC.md`, `docs/product/SCOPE.md`, `docs/architecture/ARCHITECTURE.md`, `ADR-001`–`ADR-004`, `docs/engineering/TESTING_STRATEGY.md`, and `ai-prompts/_state/SPEC-LOCK.md`.

Session decisions recorded `2026-12-04`:
- Conservative defaults in `SPEC-LOCK.md` approved for end-to-end execution (formal client M3 signatory remains `OPEN`).
- `LC-04` export formats: `csv` (formula-escaped) + `json` (canonical key order). PDF excluded.
- `DG-09` export storage: private local directory (`EXPORT_STORAGE_DIR` outside `public/`).
- Stages `70`–`71`: local PostgreSQL 17 staging verification + `pg_dump` isolated restore drill; external HTTPS host flagged as human-only pending.

## 1. Module layout and folder structure

All `ARCHITECTURE.md` modules map one-to-one under `src/lib/`:

| Module (`ARCHITECTURE.md`) | Path | Responsibility |
|---|---|---|
| Operator identity | `src/lib/identity/` | Argon2id password hashing, `iron-session` + PostgreSQL `OperatorSession`, CSRF validation, `OperatorContext` & `WorkerContext` authorization |
| Listing / keyword intake | `src/lib/listing/` | Pure allow-list validators (title, 5 bullets, keywords, ASIN label; no truncation), `ListingCheck` & `Keyword` CRUD, hard page caps |
| Versioned stored limit set | `src/lib/limits/` | Immutable `LimitSet` + 6 `LimitRule` records, version creation, atomic approval (single active set per business) |
| Character counting | `src/lib/counting/` | Pure `countField(text, rule)` (`code_points` / `utf8_bytes` after NFC), `evaluateField`, `evaluateFields` |
| Literal keyword matching | `src/lib/matching/` | Pure `normalizeKeyword`, `deduplicateKeywords`, `matchKeyword` (locale case-insensitive, literal token/phrase, no stemming/synonyms) |
| Review & check run | `src/lib/review/` | Pure `transition(state, event)` state machine (`draft -> checked -> reviewed -> exported`), transactional `runCheck`, `markReviewed` |
| Checklist export | `src/lib/export/` | Pure `buildChecklist`, `escapeSpreadsheetCell`, CSV/JSON writers, private storage adapter (`EXPORT_STORAGE_DIR`), idempotent `createExport` |
| Audit | `src/lib/audit/` | Append-only `AuditEntry` writer and business-scoped reader (IDs & action codes only; zero listing text) |
| Privacy / retention | `src/lib/privacy/` | Pure retention date cutoff maths, `purgeExpired` & `eraseOperatorData` domain logic backing CLI scripts |
| Shared foundations | `src/lib/foundations/` | Fail-fast Zod env schema, Prisma singleton, redacted JSON logger, error envelope + HTTP mapper, security headers, injectable clock/IDs, version guard, rate limiter, IST formatter |

App Router surfaces under `src/app/`:
- Pages: `/`, `/login`, `/listings`, `/listings/new`, `/listings/[id]`, `/limits`, `/audit`
- API route handlers (same-origin UI only, cookie + CSRF authenticated except `/api/health/*` and `/api/auth/login`):
  - `/api/health/live`, `/api/health/ready`
  - `/api/auth/login`, `/api/auth/logout`, `/api/auth/session`
  - `/api/listings`, `/api/listings/[id]`, `/api/listings/[id]/check`, `/api/listings/[id]/review`, `/api/listings/[id]/exports`
  - `/api/exports/[exportId]/download`
  - `/api/limits`, `/api/limits/[id]/approve`
  - `/api/audit`

One-off CLI scripts under `scripts/` (never exposed as HTTP endpoints):
- `prisma/seed.ts`, `scripts/create-operator.ts`, `scripts/purge-expired.ts`, `scripts/erase-operator-data.ts`, `scripts/perf-smoke.ts`, `scripts/staging-smoke.ts`

CI scripts under `scripts/ci/`:
- `check-invisible-chars.mjs`, `check-test-integrity.mjs`, `check-protected-files.mjs`, `check-secrets.mjs`, `check-commit-msg.mjs`, `invisible-allowlist.txt`, `README.md`

## 2. Approved dependency list (verified against npm registry `2026-12-04`)

All versions pinned exactly in `package.json` and locked in `package-lock.json`. Node.js runtime: `v20.20.2` (LTS). No external package may be added without updating this plan.

| Package | Version | Scope | Registry link | Created (age) | Licence (SPDX) | Purpose |
|---|---|---|---|---|---|---|
| `next` | `16.5.0` | runtime | https://www.npmjs.com/package/next | 2011-07-11 (>15 yr) | MIT | Full-stack App Router framework (`ADR-001`, patched PostCSS, Node >=20.9) |
| `react` | `19.3.1` | runtime | https://www.npmjs.com/package/react | 2011-10-26 (>15 yr) | MIT | UI library required by Next.js |
| `react-dom` | `19.3.1` | runtime | https://www.npmjs.com/package/react-dom | 2014-05-06 (>12 yr) | MIT | React DOM renderer |
| `@prisma/client` | `6.12.0` | runtime | https://www.npmjs.com/package/@prisma/client | 2020-01-15 (>6 yr) | Apache-2.0 | Parameterised PostgreSQL ORM client (`DEPLOYMENT.md`, avoids `effect` ReDoS in >=6.13) |
| `pg` | `8.23.1` | runtime | https://www.npmjs.com/package/pg | 2010-12-19 (>15 yr) | MIT | Direct PostgreSQL client for migration rollback & `EXPLAIN` scripts |
| `zod` | `4.6.7` | runtime | https://www.npmjs.com/package/zod | 2020-03-07 (>6 yr) | MIT | Shared allow-list schema validation (`§S6`, patched collection DoS) |
| `argon2` | `0.45.2` | runtime | https://www.npmjs.com/package/argon2 | 2015-12-19 (>10 yr) | MIT | Argon2id password hashing (`§S1` V6) |
| `iron-session` | `8.0.4` | runtime | https://www.npmjs.com/package/iron-session | 2020-03-05 (>6 yr) | MIT | Signed/encrypted cookie seal wrapping DB session ID (`ADR-003`) |
| `prisma` | `6.12.0` | dev | https://www.npmjs.com/package/prisma | 2016-06-03 (>10 yr) | Apache-2.0 | Schema generation and ordered SQL migrations |
| `typescript` | `5.9.3` | dev | https://www.npmjs.com/package/typescript | 2012-10-01 (>14 yr) | Apache-2.0 | Strict static typing |
| `@types/node` | `20.19.43` | dev | https://www.npmjs.com/package/@types/node | 2016-05-17 (>10 yr) | MIT | Node 20 type definitions |
| `@types/react` | `19.3.3` | dev | https://www.npmjs.com/package/@types/react | 2016-05-17 (>10 yr) | MIT | React type definitions |
| `@types/react-dom` | `19.3.0` | dev | https://www.npmjs.com/package/@types/react-dom | 2016-05-17 (>10 yr) | MIT | React DOM type definitions |
| `@types/pg` | `8.23.1` | dev | https://www.npmjs.com/package/@types/pg | 2016-05-17 (>10 yr) | MIT | `pg` type definitions |
| `tsx` | `4.23.15` | dev | https://www.npmjs.com/package/tsx | 2015-08-20 (>11 yr) | MIT | Execute one-off TypeScript CLI scripts (`seed`, `create-operator`, `purge-expired`, `erase-operator-data`) |
| `eslint` | `10.16.0` | dev | https://www.npmjs.com/package/eslint | 2013-07-04 (>13 yr) | MIT | Static lint checks |
| `eslint-config-next` | `16.5.0` | dev | https://www.npmjs.com/package/eslint-config-next | 2015-09-21 (>11 yr) | MIT | Next.js native flat ESLint rules |
| `prettier` | `3.10.2` | dev | https://www.npmjs.com/package/prettier | 2017-01-10 (>9 yr) | MIT | Code formatter |
| `vitest` | `4.1.12` | dev | https://www.npmjs.com/package/vitest | 2021-12-03 (>5 yr) | MIT | Deterministic unit, integration, component, security, concurrency runner (patched tinypool) |
| `@vitest/coverage-v8` | `4.1.12` | dev | https://www.npmjs.com/package/@vitest/coverage-v8 | 2023-06-06 (>3 yr) | MIT | Branch coverage reporting (`50`) |
| `fast-check` | `4.11.0` | dev | https://www.npmjs.com/package/fast-check | 2017-12-28 (>8 yr) | MIT | Property-based testing for state machine, counting & escaping (`§S7`) |
| `jsdom` | `26.1.0` | dev | https://www.npmjs.com/package/jsdom | 2011-11-21 (>15 yr) | MIT | DOM environment for React UI state tests (`38`) |
| `@testing-library/react` | `16.3.3` | dev | https://www.npmjs.com/package/@testing-library/react | 2019-05-30 (>7 yr) | MIT | Accessible query component tests (`38`) |
| `@vitejs/plugin-react` | `5.2.0` | dev | https://www.npmjs.com/package/@vitejs/plugin-react | 2021-09-20 (>5 yr) | MIT | JSX transform in Vitest component tests |
| `@playwright/test` | `1.65.2` | dev | https://www.npmjs.com/package/@playwright/test | 2020-09-24 (>6 yr) | Apache-2.0 | E2E browser journeys J1–J3 (`52`) & mobile reflow (`56`) |
| `@axe-core/playwright` | `4.10.2` | dev | https://www.npmjs.com/package/@axe-core/playwright | 2021-06-02 (>5 yr) | MPL-2.0 | WCAG 2.2 AA automated scanning (`56`, dev-only; flagged `REVIEW` for counsel in `63`) |

*Styling:* Vanilla CSS custom properties in `src/app/globals.css` — zero runtime CSS-in-JS or styling dependencies to minimise bundle size on low-end Android devices (`§S4`, `§S12`).
*CSV/JSON:* Small zero-dependency RFC 4180 CSV writer + canonical JSON serializer to eliminate external parser attack surface.
*Explicitly excluded dependencies:* Any Amazon SDK, LLM/model SDK, payment SDK, queue library, analytics/telemetry library, PDF library.

## 3. Ordered vertical slices

Branch convention (`§S8`): `feat/<case-or-feature>-<slug>`. Single working branch `main` used when executing linearly in local trunk-based mode, with one Conventional Commit per green slice.

| Slice | Prompt(s) | Milestone | Goal | Est. files | Case IDs owned / supported | Gates | Done check |
|---|---|---|---|---:|---|---|---|
| S0 | `12-scaffold` | M1 | App skeleton, pinned deps, TS strict, lint, format, Vitest, Playwright, network guard, env schema, `.env.example`, `.cursorignore`, `AGENTS.md`, `docs/README-DEV.md` | 14 | `LC-X-LOG`, `LC-X-NOAMZ` (groundwork) | DG-01, DG-02 | `npm ci`, `lint`, `format:check`, `typecheck`, `test`, `build`, `audit` |
| S1 | `13-ci-guardrails` | M1 | GitHub Actions CI (SHA-pinned, least privilege), `CODEOWNERS`, PR template, 5 CI guardrail scripts + fixture tests | 12 | — | none | Fixture pass/fail tests + local CI script run green |
| S2 | `14-data-model` | M1 | Prisma schema, reversible SQL migration (`up` & `down`), DB check constraints, partial unique approved-limit index, `CheckRun` snapshots, synthetic seed (Businesses A & B), DB constraint tests | 7 | `LC-F1-F`, `LC-X-IDEM`, `LC-X-VER` (groundwork) | LC-01..04, DG-02/05/06/09/11 | `up -> down -> up` on disposable PG + DB integration tests green |
| S3 | `15-auth-permissions` | M1 | Operator login/logout, Argon2id, `iron-session` + DB `OperatorSession`, rotation, CSRF, login rate limit, `requireOperator`, `worker` actor whitelist, `create-operator` CLI, audit writer, denial helper + tests | 14 | `LC-X-SEC`, `LC-F1-F`..`LC-F4-F` (groundwork) | DG-01, DG-03, DG-04 | Session rotation, logout invalidation, CSRF, 429, denial helper tests green |
| S4 | `16-cross-cutting-foundations` | M1 | Full env schema, redacted JSON logger + request ID, error envelope + HTTP mapper, `/api/health/live` & `/ready`, security headers (`middleware.ts` / `next.config.ts`), validation/version/idempotency helpers, clock/ID source, outbound guard | 12 | `LC-X-LOG`, `LC-X-NOAMZ` | LC-01..04 (defaults) | Redaction marker test, 409 stale test, header test, network guard test green |
| S5 | `20-feature-F1` (**Golden example**) | M1 | Listing intake pure validators, `createListing`/`updateListing`/`listListings`, `/api/listings*`, paste form + empty state + listings list page, unit & integration & denial tests | 12 | `LC-F1-P`, `LC-F1-F` | LC-01..03, DG-05, DG-07 | Unit + PG integration + denial tests green; marked golden example |
| S6 | `21-feature-F2` | M2 | Pure `countField`/`evaluateField`/`evaluateFields` (`code_points` & `utf8_bytes` NFC), versioned `LimitSet` service (immutable approved, atomic swap), `FieldResult` persistence, `/api/limits*`, `/limits` UI, results panel | 12 | `LC-F2-P`, `LC-F2-F`, `LC-X-CNT`, `LC-X-VER` (limit part) | LC-01, DG-02 | Hand-counted Unicode boundary unit + PG integration + denial tests green |
| S7 | `22-feature-F3` | M2 | Pure `normalizeKeyword`/`matchKeyword` (literal locale case-insensitive, no stemming/synonyms), pure `transition(state, event)` state machine, transactional `runCheck`, `markReviewed`, `/api/listings/[id]/check` & `/review`, workspace UI | 11 | `LC-F3-P`, `LC-F3-F`, `LC-X-ST`, `LC-X-CNT`, `LC-X-IDEM`, `LC-X-VER` | LC-02, LC-01, DG-05, DG-06 | Matching, state machine, property tests, idempotency, denial tests green |
| S8 | `23-feature-F4` + `33-files-and-storage` | M2 | Pure `buildChecklist`, `escapeSpreadsheetCell`, RFC 4180 CSV & canonical JSON writers, private `EXPORT_STORAGE_DIR` adapter, idempotent `createExport` + retry, ownership-checked download route, export UI & history | 12 | `LC-F4-P`, `LC-F4-F`, `LC-X-ST`, `LC-X-VER`, `LC-X-RET` | LC-04, DG-09, DG-12 | Formula escaping, storage atomic write, path-traversal, failure retry, denial tests green |
| S9 | `38-ui-states-and-a11y` | M2 | Shared loading/empty/error/denied/config-blocker states, error summary focus, live regions, 24×24px targets, 320px/200% zoom reflow, WCAG AA contrast, `prefers-reduced-motion`, component tests | 10 | `LC-F1-F`..`LC-F4-F` (UI states) | none | Component tests + keyboard & responsive verification green |
| S10 | `39-privacy-consent-retention` | M2 | Retention maths, `purge-expired` CLI (dry-run default, `--apply`), `erase-operator-data` CLI, `docs/handover/DATA_INVENTORY.md`, PG integration tests | 6 | `LC-X-RET`, `LC-X-LOG` | LC-04, DG-10 | Dry-run deletes nothing; `--apply` deletes expired only; zero listing text logged |
| S11 | `50`–`57` | M3 | Unit gap pass + coverage (`50`), integration tests (`51`), E2E journeys J1–J3 (`52`), negative/security/privacy matrix (`53`), concurrency/race tests ×20 runs (`54`), evidence register (`55`), axe-core + responsive + keyboard checks (`56`), perf smoke + `EXPLAIN` + N+1 (`57`), refresh `55` | 15 (sub-steps per prompt) | All `LC-F1`..`LC-F4` (P/F) + `LC-X-*` except `LC-X-OPS` | LC-05 (synthetic fixtures) | All suites pass deterministically; evidence written to `docs/engineering/TEST_EVIDENCE.md` |
| S12 | `60`–`63` | M3 | Self-review cleanup (`60`), security code review (`61`), independent spec review (`62`), supply-chain & licence audit (`63`) | 4 reports + tidy | All | LC-06 (default policy) | Zero unresolved critical/high defects |
| S13 | `70`–`73` + final `55` | M3 | Local staging deploy & smoke (`70`), runbook + `pg_dump` isolated restore drill (`71`), final `55` refresh for `LC-X-OPS`, as-built + handover pack + `CHANGELOG.md` + `README.md` (`72`), release-gate audit (`73`) | 8 | `LC-X-OPS` + full gate | LC-01..06 (external gates flagged honestly) | Smoke + restore drill recorded; external host & client signatory marked pending human-only |

*Blocked slices status:* No slice is technically blocked for pilot build because session defaults are approved in `SPEC-LOCK.md`; formal **client acceptance gates** (`LC-05` signatory, `LC-06` contract/tax/IP, authoritative Amazon limit values for `LC-01`, external HTTPS host for `70`) remain explicitly flagged `OPEN` for M3 human sign-off and will be reported truthfully in `73-release-gate-audit.md`.

## 4. Milestone grouping (`SCOPE.md`)

- **M1 — Scope feasibility:** `10`, `11`, S0 (`12`), S1 (`13`), S2 (`14`), S3 (`15`), S4 (`16`), S5 (`20` — F1 intake, sample fixtures, permissions; provider sandbox N/A per DG-08).
- **M2 — Reviewable pilot:** S6 (`21` — F2), S7 (`22` — F3), S8 (`23` + `33` — F4 + private storage), S9 (`38` — UI states & a11y), S10 (`39` — privacy/retention).
- **M3 — Handover:** S11 (`50`–`57` — tests & evidence), S12 (`60`–`63` — reviews & dependency audit), S13 (`70`–`73` — staging, restore drill, handover pack, release gate audit).

## 5. Golden-example rule

Slice **S5 (`20-feature-F1.md`)** establishes the canonical codebase style copied by S6 (`21`), S7 (`22`), S8 (`23`/`33`), and S10 (`39`):
- Pure validation/computation functions returning typed results (no DB/framework imports inside pure modules).
- Repository functions taking explicit `businessId` on every query (never unscoped `findUnique` without verifying `businessId`).
- Service functions taking explicit `ActorContext`, calling `requireOperator` / `requireCapability`, opening explicit transactions where state changes, and writing `AuditEntry` records with IDs/action codes only.
- Thin Next.js App Router route handlers: verify CSRF on mutations → authenticate → parse JSON with Zod → call domain service → return JSON or mapped error envelope.
- Tests organised as unit (`tests/unit/*.test.ts`) + real-PostgreSQL integration (`tests/integration/*.test.ts`) embedding case IDs in every test name and reusing `tests/setup/denial-helper.ts`.

## 6. Risk list and mitigations

| Risk | Severity | Mitigation | Verifying test / stage |
|---|---|---|---|
| UTF-16 `String.length` miscounts emoji, astral characters, or decomposed accents | High | NFC normalise before counting; `Array.from(nfc).length` for `code_points`, `Buffer.byteLength(nfc, 'utf8')` for `utf8_bytes`; ban `.length` on user copy in counting paths | `LC-X-CNT` (`21`, `50`, `60`) |
| Cross-operator data leak via ID tampering or unscoped query | Critical | `businessId NOT NULL` on every table; composite scoping checks in every repository method; `404` on foreign single-resource IDs; denial matrix test | `LC-X-SEC` (`15`, `53`, `61`) |
| Spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`, or leading spaces before them) | High | `escapeSpreadsheetCell` applied to every exported cell; prefixes `'` whenever trimmed-start or raw value begins with a dangerous character; RFC 4180 quoting | `LC-F4-F`, `LC-X-RET` (`23`, `33`, `50`, `53`) |
| Silent truncation of overlong listing copy or keywords | High | No `.slice()` on user copy; strict Zod + pure validator caps rejecting overlong inputs with field errors naming field & fix | `LC-F1-F` (`20`, `50`, `53`) |
| Stale writes / duplicate check results / overwritten prior exports under concurrency | High | Optimistic `version` integer compare-and-set (`409` on mismatch); immutable `CheckRun` snapshot; DB unique constraints `(listingCheckId, listingVersion, limitSetVersion)` and `(businessId, listingCheckId, exportId)`; `SERIALIZABLE` / row-lock transactions | `LC-X-IDEM`, `LC-X-VER`, `LC-X-ST` (`14`, `22`, `23`, `54`) |
| Listing text or credentials leaking into logs, URLs, or audit entries | High | Structured logger key + nested-object redaction; unique marker leak tests; audit entries accept IDs/codes only; opaque URLs | `LC-X-LOG` (`16`, `51`, `53`) |
| Accidental outbound HTTP request (`LIMIT_SOURCE_URL` or Amazon call) | Critical | No HTTP client in domain modules; `LIMIT_SOURCE_URL` rendered as plain text only; global test network guard throwing on non-local hosts | `LC-X-NOAMZ` (`12`, `16`, `51`, `52`, `53`) |
| Hidden Unicode bidi / zero-width characters in source changing counts | Medium | CI `check-invisible-chars.mjs` scanning tracked files with explicit allow-list for named Unicode test fixtures | `13`, `60` |
| Unapproved Amazon compliance / ranking wording | Medium | Automated assertion checking rendered UI copy and export bytes contain none of `"compliant"`, `"approved by Amazon"`, `"will rank"`, `"SEO score"` | `LC-F3-F`, `LC-X-NOAMZ` (`53`, `62`) |

## 7. Case ID assignment completeness check

- `LC-F1-P`, `LC-F1-F` → S5 (`20`), S11 (`50`, `51`, `52`, `53`)
- `LC-F2-P`, `LC-F2-F` → S6 (`21`), S11 (`50`, `51`, `52`, `53`)
- `LC-F3-P`, `LC-F3-F` → S7 (`22`), S11 (`50`, `51`, `52`, `53`)
- `LC-F4-P`, `LC-F4-F` → S8 (`23`, `33`), S11 (`50`, `51`, `52`, `53`, `54`)
- `LC-X-ST` → S7 (`22`), S8 (`23`), S11 (`50`, `51`, `54`)
- `LC-X-CNT` → S6 (`21`), S7 (`22`), S11 (`50`)
- `LC-X-IDEM` → S2 (`14`), S7 (`22`), S11 (`51`, `54`)
- `LC-X-VER` → S2 (`14`), S6 (`21`), S7 (`22`), S8 (`23`), S11 (`51`, `52`, `54`)
- `LC-X-NOAMZ` → S0 (`12`), S4 (`16`), S11 (`51`, `52`, `53`)
- `LC-X-SEC` → S3 (`15`), S11 (`51`, `52`, `53`)
- `LC-X-LOG` → S0 (`12`), S4 (`16`), S10 (`39`), S11 (`51`, `53`)
- `LC-X-RET` → S8 (`23`, `33`), S10 (`39`), S11 (`50`, `53`)
- `LC-X-OPS` → S13 (`70`, `71`), final `55`
