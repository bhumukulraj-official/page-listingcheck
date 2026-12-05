# PROGRESS — ListingCheck build ledger

Build agents update this file at the end of every stage. Status values: `NOT STARTED`, `IN PROGRESS`, `DONE`, `BLOCKED (<ID>)`. Case status: `NOT RUN`, `PASS`, `FAIL`. Never write `PASS` without a recorded run in `docs/engineering/TEST_EVIDENCE.md`.

## Prompts
| File | Stage | Status | Commit / PR | Notes |
|---|---|---|---|---|
| 10-discovery-spec-lock.md | Start | DONE | c1dfd65 | SPEC-LOCK.md written with LC-01..LC-06 & DG-01..DG-12 defaults |
| 11-plan.md | Start | DONE | e7ba1b3 | PLAN.md written with verified npm deps and slices S0–S13 |
| 12-scaffold.md | Start | DONE | abe6d27 | Next.js 16.5.0, TS strict, Prisma 6.12, Zod 4.6, Vitest 4.1, 0 audit vulns |
| 13-ci-guardrails.md | Start | DONE | d6037a2 | SHA-pinned CI workflow, CODEOWNERS, PR template, 5 guardrail scripts + tests |
| 14-data-model.md | Start | DONE | 4c7ed2b | Schema, reversible migration (up/down/up verified), ADR-005, seed, 7 DB tests |
| 15-auth-permissions.md | Start | DONE | 052e33c | Argon2id, iron-session + DB sessions, CSRF, rate limit, worker whitelist, CLI, denial helper |
| 16-cross-cutting-foundations.md | Start | DONE | 82b9ad4 | Redacted JSON logger, headers + proxy, error envelope, health endpoints, time/concurrency/validation helpers |
| 20-feature-F1.md | Build | DONE | 7ccf894 | Golden-example F1 listing intake: schemas, repo, service, routes, AppShell, ListingForm, pages, unit+integration tests |
| 21-feature-F2.md | Build | DONE | 8d93352 | Versioned LimitSet service/UI, pure counting engine (NFC code_points/utf8_bytes), check & review APIs, audit log UI |
| 22-feature-F3.md | Build | DONE | fdbee07 | Pure literal keyword matcher (zero dynamic RegExp, token boundaries, locale folding), atomic CheckRun wiring, UI panel + filter |
| 23-feature-F4.md | Build | DONE | 4032688 | Formula-escaped CSV & canonical JSON export, advisory-locked EXP-YYYY-NNNN numbering, private storage write/SHA-256 download, retryable failure, UI |
| 33-files-and-storage.md | Build | DONE | 968aa52 | Hardened private EXPORT_STORAGE_DIR (0700/0600, symlink/traversal/public blocks, SHA-256 tamper detection, orphan tmp purge, HTTP delivery tests) |
| 38-ui-states-and-a11y.md | Build | DONE | 98ec7e1 | Loading skeletons, error boundary, 404 page, login card styles, status filter nav on /listings, component a11y & copy tests |
| 39-privacy-consent-retention.md | Build | DONE | 5e64339 | Retention purge & workspace erasure CLIs (dry-run default, --confirm-production guard), DPDP access API, DATA_INVENTORY.md |
| 50-unit-test-gap-pass.md | Test | DONE | c987c32 | Added boundary, IST midnight rollover, CRLF/ZWJ/Devanagari/emoji, state machine, env-secret, rate-limiter unit gap tests |
| 51-integration-tests.md | Test | DONE | 10c53ec | Full HTTP API route-handler lifecycle test (login->F1->F2/F3->review->F4->edit->new-limit->privacy->audit->logout) & network guard |
| 52-e2e-acceptance.md | Test | DONE | 815ddc5 | Playwright Chromium E2E acceptance journey (F1->F2/F3->review->F4 CSV/JSON download->limit v2 re-check->audit->cross-operator 404->0 external requests) |
| 53-negative-security-privacy-tests.md | Test | DONE | 3906a54 | Negative 401/403 CSRF/404 IDOR matrix across all endpoints, SQLi/XSS, 413 cap, 429 export rate limit, log redaction, static SAST/NOAMZ |
| 54-concurrency-idempotency-resilience.md | Test | DONE | 0e1dc38 | Concurrent check runs, same/distinct exportId races (advisory lock EXP-YYYY-NNNN), optimistic lock PATCH, LimitSet approval race, storage rollback |
| 55-test-evidence-register.md | Test | DONE | 487f7bf | Updated pass 2: all 17 cases recorded (16 PASS automated + LC-X-OPS PASS local staging & 516ms restore drill) |
| 56-accessibility-and-responsive-checks.md | Test | DONE | 17445f5 | Playwright axe-core WCAG 2.2 AA (0 critical/serious across all 6 screens), skip-link Tab focus, 0px overflow at 375/768/1280px (fixed 4px /limits mobile wrap) |
| 57-performance-smoke.md | Test | DONE | 925fdd6 | Max-size 12k-char + 200 adversarial-keyword anti-ReDoS p95 < 50ms & CSV/JSON serialization p95 < 20ms smoke |
| 60-self-review-and-human-pass.md | Review | DONE | 67ade34 | Diff audit clean (0 TODO/any/protected edits); fixed 4 stale npm script paths in package.json; REVIEW-60-SELF.md |
| 61-security-review.md | Review | DONE | 5ce3025 | OWASP ASVS 5.0 + DPDP threat review: 0 critical/high/medium findings; 3 low notes in REVIEW-61-SECURITY.md |
| 62-independent-review.md | Review | DONE | 3673461 | Cold-reader review recorded (REVIEW-62-INDEPENDENT.md); separate human reviewer pending M3 sign-off |
| 63-supply-chain-and-license-audit.md | Review | DONE | 862d20a | 0 CVEs (prod+dev), 26/26 exact pins, SHA-pinned CI actions, 3 weak-copyleft REVIEW flags in DEPENDENCY-AUDIT.md |
| 70-deployment-staging.md | Ship | DONE | 66d008e | Local staging DB listingcheck_staging migrated/seeded, Next.js prod live on 0.0.0.0:3000, full smoke PASS (STAGING-RECORD.md); external HTTPS host pending |
| 71-backup-restore-runbook.md | Ship | DONE | d4cb608 | RUNBOOK.md + isolated pg_dump/pg_restore drill (516ms RTO, 11-table parity, SHA-256 export match) in RESTORE-DRILL.md |
| 72-handover-docs.md | Ship | DONE | 12b8e0d | Added docs/architecture/AS-BUILT.md, docs/handover/HANDOVER-PACK.md, and updated README.md |
| 73-release-gate-audit.md | Ship | DONE | HEAD | CONDITIONAL GO: 0 engineering blockers; human-only LC-01..06 signatory, independent human PR review & external HTTPS host remain (RELEASE-GATE-AUDIT.md) |
| 90-bugfix.md, 91-change-request.md, 92-resume-context.md, 93-dependency-update.md | Utility | on demand | | |

## Acceptance cases
Rows `LC-F*` come from `docs/engineering/TESTING_STRATEGY.md`. Rows `LC-X-*` are check IDs assigned by this suite to the "Counting, matching and version checks" and "Security and operational checks" sections of that file, so they can be tracked.

| Case ID | Behaviour | Owning prompt(s) | Level | Status |
|---|---|---|---|---|
| LC-F1-P | Save title, five bullets, keywords, optional valid ASIN label with limit-set version | 20 | unit, integration, e2e (52) | PASS (17445f5) |
| LC-F1-F | Overlong input, missing bullet slot, invalid ASIN label leaves draft unvalidated, no truncation. Worker/anonymous/cross-operator denied | 20, 53 | unit, integration | PASS (17445f5) |
| LC-F2-P | Per-field count, limit, pass/over status with source/version | 21 | unit, integration, e2e (52) | PASS (17445f5) |
| LC-F2-F | Missing/invalid limit set leaves check incomplete. Worker/anonymous cannot change limits. Cross-operator denied | 21, 53 | unit, integration | PASS (17445f5) |
| LC-F3-P | Per-keyword present/missing, matched field, count under literal rule | 22 | unit, integration, e2e (52) | PASS (17445f5) |
| LC-F3-F | No stemming/synonym/translation/ranking. Invalid input retryable. "keyword not found" label. Worker cannot edit keywords. Cross-operator denied | 22, 53 | unit, integration | PASS (17445f5) |
| LC-F4-P | Export has counts/limits, keyword status, ASIN label, timestamp, source/version disclaimer | 23, 33 | unit, integration, e2e (52) | PASS (17445f5) |
| LC-F4-F | Empty state when no completed check. Failure retryable and leaves check unchanged. Anonymous/cross-operator denied. Formula cells escaped | 23, 33, 53 | unit, integration | PASS (17445f5) |
| LC-X-ST | Every legal and illegal transition of `draft → checked → reviewed → exported`, including edit, re-check, failed export | 22, 23, 50 | unit, integration | PASS (17445f5) |
| LC-X-CNT | Character/byte/locale boundaries, exactly-at-limit, over-limit, empty bullets, punctuation, duplicate keywords | 21, 22, 50 | unit | PASS (17445f5) |
| LC-X-IDEM | Same listing + limit version re-run creates no duplicate results | 22, 54 | integration | PASS (17445f5) |
| LC-X-VER | Limit update creates a new version, requires re-check, preserves prior exports | 21, 22, 23, 54 | integration, e2e (52) | PASS (17445f5) |
| LC-X-NOAMZ | No network request to Amazon. No ranking/compliance claim in any output | 16, 51, 53 | integration | PASS (17445f5) |
| LC-X-SEC | Anonymous/cross-operator cannot read listings, limit sets, results, exports. Worker cannot change limits/keywords/export | 15, 53 | integration | PASS (17445f5) |
| LC-X-LOG | Listing/keyword data absent from logs and URLs | 16, 53 | integration | PASS (17445f5) |
| LC-X-RET | Retention and formula escaping verified | 33, 39, 50 | unit, integration | PASS (17445f5) |
| LC-X-OPS | Staging smoke, isolated restore, one representative listing/limit/keyword/export verification recorded before M3 | 70, 71, 55 | manual + recorded | PASS (local drill; external HTTPS pending) |

## Decisions and deviations
- 2026-12-04 · `LC-01..LC-05`, `DG-01..DG-12`: Session owner approved executing end-to-end (`11`→`73`) using the conservative defaults in `ai-prompts/_state/SPEC-LOCK.md` (formal client acceptance signatory remains open for M3).
- 2026-12-04 · `LC-04`: Approved export formats `csv` (formula-escaped) + `json` (canonical key order); PDF excluded.
- 2026-12-04 · `DG-09`: Approved private local directory storage (`EXPORT_STORAGE_DIR` outside `public/`) served via ownership-checked download route.
- 2026-12-04 · `DG-08` / Stages `70`–`71`: No external host credentials present; local PostgreSQL 17 staging verification + `pg_dump` isolated restore drill approved; external HTTPS host marked pending human-only sign-off.
- 2026-12-04 · `DG-05`: Added immutable `CheckRun` snapshot entity so edits preserve prior `FieldResult`, `KeywordResult`, and `ExportBatch` records (documented in `SPEC-LOCK.md` & `ADR-005`).
