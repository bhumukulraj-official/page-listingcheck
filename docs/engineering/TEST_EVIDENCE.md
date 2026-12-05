# Test Evidence Register — ListingCheck

**Date:** 2026-12-04  
**Git HEAD tested:** `17445f5` (automated suites) · `862d20a` (Stage 70 local staging smoke & Stage 71 isolated restore drill; `LC-X-OPS` recorded in `66d008e` / `d4cb608`)  
**Environment:** Debian 13 (x86_64), Node.js `v20.20.2`, npm `10.8.2`, PostgreSQL `17.12` (`listingcheck_test`), Chromium `159.0.8154.6` (Playwright headless)  
**Test Data:** Strictly synthetic fixtures (`FIX-SYNTH-01..05`, `@synth.example.invalid`, `SYNTH00001..04`, `SYNTH-2026.1` / `SYNTH-2026.2`). Zero real client data or Amazon secrets.  
**AI assistance recorded per `docs/operations/CHANGE_LOG.md`:** `Arena.ai Agent Mode`

---

## 1. Execution Summary

| Suite | Command | Files | Passed | Failed | Skipped | Duration | Notes |
|---|---|---:|---:|---:|---:|---:|---|
| Unit / Component / CI | `npm test` | 10 | 50 | 0 | 0 | 3.87s | Real Vitest execution |
| Integration (PostgreSQL 17.12) | `npm run test:integration` | 12 | 51 | 0 | 0 | 15.57s | Serialized file isolation, network guard active |
| E2E + Accessibility + Responsive (Chromium) | `E2E_BASE_URL=http://127.0.0.1:3100 npx playwright test` | 2 | 3 | 0 | 0 | 19.90s | Production `next build` server, real file download, axe-core WCAG 2.2 AA |
| **Total automated tests** | | **24** | **104** | **0** | **0** | **39.34s** | `check-test-integrity.mjs`: 595 assertions, 0 `.skip`/`.only` |
| Format check | `npm run format:check` | — | PASS | 0 | — | — | Prettier clean |
| TypeScript | `npm run typecheck` | — | PASS | 0 | — | — | `tsc --noEmit` strict |
| ESLint | `npm run lint` | — | PASS | 0 | — | — | 0 errors, 0 warnings |
| Production build | `npm run build` | 22 routes | PASS | 0 | — | 1.97s | Turbopack build + TypeScript |
| Invisible chars | `node scripts/ci/check-invisible-chars.mjs` | 183 | PASS | 0 | — | — | Only allowlisted Unicode test fixture file |
| Secrets scan | `node scripts/ci/check-secrets.mjs` | 182 | PASS | 0 | — | — | 0 high-risk secret patterns |
| Protected files | `node scripts/ci/check-protected-files.mjs` | — | PASS | 0 | — | — | Zero edits to protected docs or prompts |
| Dependency audit | `npm audit` / `npm audit --omit=dev` | 501+ | PASS | 0 | — | — | 0 info/low/moderate/high/critical vulns |

---

## 2. Acceptance Case Matrix (`LC-F1..LC-F4`, `LC-X-*`)

| Case ID | Requirement Summary | Status | Levels Verified | Primary Test File(s) | Defects Found & Fixed During Verification |
|---|---|---|---|---|---|
| `LC-F1-P` | Save title, 5 bullets, keywords, optional valid ASIN label with limit-set version | **PASS** | unit, integration, e2e | `tests/unit/listing-intake.test.ts`, `tests/integration/listing-intake.test.ts`, `tests/integration/api-lifecycle.test.ts`, `tests/e2e/acceptance.spec.ts` | None open |
| `LC-F1-F` | Overlong input, missing bullet slot, invalid ASIN leaves draft unvalidated, no truncation; worker/anon/cross-op denied | **PASS** | unit, integration | `tests/unit/listing-intake.test.ts`, `tests/unit/gap-pass.test.ts`, `tests/integration/listing-intake.test.ts`, `tests/integration/security-privacy-negative.test.ts` | None open |
| `LC-F2-P` | Per-field count, limit, pass/over status with source & version snapshot | **PASS** | unit, integration, e2e | `tests/unit/counting-engine.test.ts`, `tests/integration/limits-and-counting.test.ts`, `tests/e2e/acceptance.spec.ts` | Fixed `counting/engine.ts` to use `TextEncoder` instead of Node `Buffer` for client components (`8d93352`) |
| `LC-F2-F` | Missing/invalid limit set blocks check; worker/anon cannot change limits; cross-op denied | **PASS** | unit, integration | `tests/unit/gap-pass.test.ts`, `tests/integration/limits-and-counting.test.ts`, `tests/integration/security-privacy-negative.test.ts` | Aligned DB `CHECK` values `'superseded'` and `1..5000` (`8d93352`) |
| `LC-F3-P` | Per-keyword present/missing, matched field, count under literal rule | **PASS** | unit, integration, e2e | `tests/unit/keyword-matcher.test.ts`, `tests/integration/keyword-matching.test.ts`, `tests/e2e/acceptance.spec.ts` | None open |
| `LC-F3-F` | No stemming/synonym/translation/ranking; `"Keyword not found"` label; worker/cross-op denied | **PASS** | unit, integration | `tests/unit/keyword-matcher.test.ts`, `tests/integration/keyword-matching.test.ts`, `tests/integration/security-privacy-negative.test.ts` | None open |
| `LC-F4-P` | Export contains counts/limits, keyword status, ASIN label, UTC/IST timestamp, disclaimer, SHA-256 | **PASS** | unit, integration, e2e | `tests/unit/export-formatter.test.ts`, `tests/integration/export-checklist.test.ts`, `tests/integration/export-storage.test.ts`, `tests/e2e/acceptance.spec.ts` | Quoted leading/trailing whitespace in RFC 4180 CSV (`4032688`) |
| `LC-F4-F` | Blocked without reviewed check; storage failure retryable & leaves listing unchanged; formula cells escaped; authz enforced | **PASS** | unit, integration | `tests/unit/export-formatter.test.ts`, `tests/integration/export-checklist.test.ts`, `tests/integration/export-storage.test.ts`, `tests/integration/concurrency-resilience.test.ts` | Handled concurrent same-`exportId` `P2002` race with HTTP `409 CONFLICT` instead of raw Prisma error (`0e1dc38`) |
| `LC-X-ST` | Legal & illegal transitions of `draft → checked → reviewed → exported`, edit reset, re-check, failed export | **PASS** | unit, integration | `tests/unit/gap-pass.test.ts`, `tests/integration/api-lifecycle.test.ts`, `tests/integration/export-checklist.test.ts` | None open |
| `LC-X-CNT` | NFC code points / UTF-8 bytes, exact limit, over limit, empty bullets, Devanagari, ZWJ, emoji, CRLF, punctuation, dup keywords | **PASS** | unit | `tests/unit/counting-engine.test.ts`, `tests/unit/keyword-matcher.test.ts`, `tests/unit/gap-pass.test.ts`, `tests/setup/unicode-fixtures.ts` | None open |
| `LC-X-IDEM` | Same `(listingVersion, limitSetVersion)` check & same `exportId` produce no duplicate records | **PASS** | integration | `tests/integration/keyword-matching.test.ts`, `tests/integration/export-checklist.test.ts`, `tests/integration/concurrency-resilience.test.ts` | Fixed same-`exportId` pending race (`0e1dc38`) |
| `LC-X-VER` | Limit update creates new immutable version, marks prior `superseded`, requires re-check, preserves prior exports | **PASS** | integration, e2e | `tests/integration/limits-and-counting.test.ts`, `tests/integration/api-lifecycle.test.ts`, `tests/e2e/acceptance.spec.ts` | None open |
| `LC-X-NOAMZ` | Zero network calls to Amazon (server test guard + browser request listener); zero ranking/compliance claims | **PASS** | unit, integration, e2e | `tests/setup/network-guard.ts`, `tests/integration/api-lifecycle.test.ts`, `tests/integration/security-privacy-negative.test.ts`, `tests/e2e/acceptance.spec.ts` | Removed lone `$queryRawUnsafe("SELECT 1")` in `/api/health/ready` (`3906a54`) |
| `LC-X-SEC` | Anonymous `401`, forged CSRF `403`, cross-operator IDOR `404`, worker escalation `403`, 128 KiB cap `413`, rate limit `429` | **PASS** | integration, e2e | `tests/integration/auth-permissions.test.ts`, `tests/integration/security-privacy-negative.test.ts`, `tests/e2e/acceptance.spec.ts` | None open |
| `LC-X-LOG` | Listing/keyword/ASIN/password/token absent from structured logs, URLs, error responses, and audit metadata | **PASS** | unit, integration, e2e | `tests/unit/foundations.test.ts`, `tests/unit/gap-pass.test.ts`, `tests/integration/api-lifecycle.test.ts`, `tests/integration/security-privacy-negative.test.ts`, `tests/e2e/acceptance.spec.ts` | None open |
| `LC-X-RET` | Retention purge dry-run default + `--apply` + `--confirm-production`; workspace erasure; DPDP access export; formula escaping | **PASS** | unit, integration | `tests/unit/export-formatter.test.ts`, `tests/integration/privacy-retention.test.ts` | None open |
| `LC-X-OPS` | Local staging deployment smoke, isolated `pg_dump` restore drill, representative check + export verification | **PASS** *(local drill; external HTTPS pending)* | staging + restore | `docs/operations/STAGING-RECORD.md` (`66d008e`), `docs/operations/RESTORE-DRILL.md` (`d4cb608`) | `EXP-2026-0001` SHA-256 `bd27a561...fb45` verified end-to-end; 11-table restore parity in `516ms` RTO |

---

## 3. Non-Functional Measurements

### 3.1 Performance & Anti-ReDoS (`57-performance-smoke.md`)
- Workload: `12,000`-character draft (title + 5 bullets) × `200` distinct adversarial keywords (including regex-bomb patterns `((a+)+)$`, `.*+?^[]`, and literal multi-word matches).
- Executed `50` check iterations + `25` CSV/JSON serialization iterations in `927ms` total (~`18.5ms` mean, strictly `< 50ms` p95 for count+match, strictly `< 20ms` p95 for serialization).
- Zero catastrophic backtracking (`indexOf` literal substring engine, zero dynamic `RegExp`).

### 3.2 Accessibility & Responsive Verification (`56-accessibility-and-responsive-checks.md`)
- Engine: `@axe-core/playwright@4.10.2` (`axe-core@4.10.3`) targeting `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`.
- Routes scanned: `/login`, `/listings`, `/listings/new`, `/listings/chk_synth_alpha_0001`, `/limits`, `/audit`.
- Blocking violations (`critical` / `serious`): **0 across all 6 routes**.
- Keyboard focus: `Tab` lands first on `"Skip to main content"` skip link.
- Responsive horizontal overflow (`scrollWidth - clientWidth <= 1px`): **0px across 18 route × viewport combinations** (`375×812`, `768×1024`, `1280×800`).
  - Defect found & fixed: `4px` overflow on `/limits@375px` fixed by adding `min-width: 0`, `overflow-wrap: anywhere`, and `flex-wrap: wrap` to `.fieldset`, `.grid-* > *`, and `.responsive-table td` in `src/app/globals.css` (`17445f5`).

### 3.3 Pending Human-Only Sign-Off Items
- External HTTPS staging/production hosting credentials & DNS/TLS verification (not present in sandbox; local PostgreSQL 17.12 staging drill covers Stage 70/71).
- Client acceptance review of real category limits (`LC-01`), real fixture samples (`LC-05`), and commercial/retention signatory approval (`LC-04`, `LC-06`).
- Manual screen-reader spot check (NVDA/VoiceOver) and desktop Excel/LibreOffice formula-cell visual verification.
