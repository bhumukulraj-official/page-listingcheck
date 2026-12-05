# Stage 62 — Independent Cold-Reader Review Record

**Date:** 2026-12-04  
**Reviewed commit:** `36b9cdf`  
**Reviewer status:** Structured adversarial cold-reader audit performed by `Arena.ai Agent Mode`. **Important governance note:** Per project discipline, an *actual separate human engineer* (or independent reviewer outside the authoring agent session) should review the final PR/diff before formal M3 production acceptance sign-off.

---

## 1. Cold-Reader Findings & Challenge Log

| ID | Area | Challenge Question | Evidence Checked | Status |
|---|---|---|---|---|
| IR-01 | **Data integrity** | If an operator edits a listing after exporting, can a historical export or check run silently disappear or change counts? | `CheckRun` stores immutable `titleSnapshot`, `bulletsSnapshot`, `asinLabelSnapshot`, `keywordsSnapshot`, `limitSetVersion`, `limitSource`, `countingRule`. `ExportBatch.checkRunId` uses `ON DELETE RESTRICT`. `PATCH /api/listings/[id]` increments `version`, resets status to `draft`, never deletes prior `CheckRun` or `ExportBatch` rows. Verified in `api-lifecycle.test.ts` and `acceptance.spec.ts`. | **Closed — sound** |
| IR-02 | **Concurrency** | Can two simultaneous exports reuse the same `EXP-YYYY-NNNN` number or crash with an unhandled database error on duplicate `exportId`? | `allocateNextExportNumber` acquires `pg_advisory_xact_lock` scoped by `(businessId, year)` inside the transaction. Duplicate `exportId` race maps `P2002` to HTTP `409 CONFLICT` (`0e1dc38`). Verified by 5-way simultaneous export tests (`concurrency-resilience.test.ts`). | **Closed — sound** |
| IR-03 | **Counting accuracy** | Could browser live-count differ from server check-run count? | Both `ListingForm.tsx` (client) and `checks/service.ts` (server) call the exact same pure module `src/lib/counting/engine.ts` (`TextEncoder` + `.normalize("NFC")`). | **Closed — sound** |
| IR-04 | **Keyword matching** | Could an adversarial keyword trigger regex compilation errors or ReDoS? | `src/lib/matching/engine.ts` contains zero `new RegExp(...)` on user input; uses literal `String.prototype.indexOf` + constant Unicode property regex `/[\p{L}\p{N}_]/u` for boundary characters only. 200 adversarial keywords × 12,000 chars completes in ~`18.5ms` mean (`perf-smoke.test.ts`). | **Closed — sound** |
| IR-05 | **Retention FK safety** | Does `retention-purge.ts` fail on PostgreSQL `ON DELETE RESTRICT` when deleting an expired `ListingCheck` that still has an `ExportBatch`? | `runRetentionPurge` gathers both standalone expired `ExportBatch` rows AND listing-linked `ExportBatch` rows, removes disk files, deletes `ExportBatch` first, then deletes `ListingCheck` inside one DB transaction. Verified in `privacy-retention.test.ts`. | **Closed — sound** |
| IR-06 | **Observability / Env** | Could `next start` boot with a missing required env var and only fail on first login request? | **Valid observation (Low):** In Stage 52 we observed `next start` booted cleanly without `LIMIT_SOURCE_URL` and returned `500` on first `POST /api/auth/login` when `getAppEnv()` ran lazily (without echoing secrets). Documented in `docs/operations/RUNBOOK.md` pre-start checklist (`npx tsx -e "import { getAppEnv } from './src/lib/foundations/env'; getAppEnv();"`). | **Accepted low — documented in runbook** |
| IR-07 | **Commercial / Legal boundaries** | Does any screen, CSV, JSON, or doc claim Amazon endorsement, live accuracy, or ranking improvement? | Static scan over all `src/` + runtime E2E check verified 0 occurrences. Disclaimers explicitly note snapshot origin, `SYNTH-2026.1` provisional status, and non-connection to Amazon. | **Closed — sound** |

## 2. Verdict
- **Automated code & architecture readiness:** **PASS** (0 critical/high/medium defects; 1 low operational note `IR-06` addressed via runbook pre-start env probe).
- **Independent human reviewer sign-off:** **PENDING HUMAN ACTION** prior to M3 external release.
