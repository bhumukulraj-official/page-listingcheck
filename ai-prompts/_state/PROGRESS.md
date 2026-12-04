# PROGRESS — ListingCheck build ledger

Build agents update this file at the end of every stage. Status values: `NOT STARTED`, `IN PROGRESS`, `DONE`, `BLOCKED (<ID>)`. Case status: `NOT RUN`, `PASS`, `FAIL`. Never write `PASS` without a recorded run in `docs/engineering/TEST_EVIDENCE.md`.

## Prompts
| File | Stage | Status | Commit / PR | Notes |
|---|---|---|---|---|
| 10-discovery-spec-lock.md | Start | NOT STARTED | | |
| 11-plan.md | Start | NOT STARTED | | |
| 12-scaffold.md | Start | NOT STARTED | | |
| 13-ci-guardrails.md | Start | NOT STARTED | | |
| 14-data-model.md | Start | NOT STARTED | | |
| 15-auth-permissions.md | Start | NOT STARTED | | |
| 16-cross-cutting-foundations.md | Start | NOT STARTED | | |
| 20-feature-F1.md | Build | NOT STARTED | | |
| 21-feature-F2.md | Build | NOT STARTED | | |
| 22-feature-F3.md | Build | NOT STARTED | | |
| 23-feature-F4.md | Build | NOT STARTED | | |
| 33-files-and-storage.md | Build | NOT STARTED | | |
| 38-ui-states-and-a11y.md | Build | NOT STARTED | | |
| 39-privacy-consent-retention.md | Build | NOT STARTED | | |
| 50-unit-test-gap-pass.md | Test | NOT STARTED | | |
| 51-integration-tests.md | Test | NOT STARTED | | |
| 52-e2e-acceptance.md | Test | NOT STARTED | | |
| 53-negative-security-privacy-tests.md | Test | NOT STARTED | | |
| 54-concurrency-idempotency-resilience.md | Test | NOT STARTED | | |
| 55-test-evidence-register.md | Test | NOT STARTED | | |
| 56-accessibility-and-responsive-checks.md | Test | NOT STARTED | | |
| 57-performance-smoke.md | Test | NOT STARTED | | |
| 60-self-review-and-human-pass.md | Review | NOT STARTED | | |
| 61-security-review.md | Review | NOT STARTED | | |
| 62-independent-review.md | Review | NOT STARTED | | |
| 63-supply-chain-and-license-audit.md | Review | NOT STARTED | | |
| 70-deployment-staging.md | Ship | NOT STARTED | | |
| 71-backup-restore-runbook.md | Ship | NOT STARTED | | |
| 72-handover-docs.md | Ship | NOT STARTED | | |
| 73-release-gate-audit.md | Ship | NOT STARTED | | |
| 90-bugfix.md, 91-change-request.md, 92-resume-context.md, 93-dependency-update.md | Utility | on demand | | |

## Acceptance cases
Rows `LC-F*` come from `docs/engineering/TESTING_STRATEGY.md`. Rows `LC-X-*` are check IDs assigned by this suite to the "Counting, matching and version checks" and "Security and operational checks" sections of that file, so they can be tracked.

| Case ID | Behaviour | Owning prompt(s) | Level | Status |
|---|---|---|---|---|
| LC-F1-P | Save title, five bullets, keywords, optional valid ASIN label with limit-set version | 20 | unit, integration, e2e (52) | NOT RUN |
| LC-F1-F | Overlong input, missing bullet slot, invalid ASIN label leaves draft unvalidated, no truncation. Worker/anonymous/cross-operator denied | 20, 53 | unit, integration | NOT RUN |
| LC-F2-P | Per-field count, limit, pass/over status with source/version | 21 | unit, integration, e2e (52) | NOT RUN |
| LC-F2-F | Missing/invalid limit set leaves check incomplete. Worker/anonymous cannot change limits. Cross-operator denied | 21, 53 | unit, integration | NOT RUN |
| LC-F3-P | Per-keyword present/missing, matched field, count under literal rule | 22 | unit, integration, e2e (52) | NOT RUN |
| LC-F3-F | No stemming/synonym/translation/ranking. Invalid input retryable. "keyword not found" label. Worker cannot edit keywords. Cross-operator denied | 22, 53 | unit, integration | NOT RUN |
| LC-F4-P | Export has counts/limits, keyword status, ASIN label, timestamp, source/version disclaimer | 23, 33 | unit, integration, e2e (52) | NOT RUN |
| LC-F4-F | Empty state when no completed check. Failure retryable and leaves check unchanged. Anonymous/cross-operator denied. Formula cells escaped | 23, 33, 53 | unit, integration | NOT RUN |
| LC-X-ST | Every legal and illegal transition of `draft → checked → reviewed → exported`, including edit, re-check, failed export | 22, 23, 50 | unit, integration | NOT RUN |
| LC-X-CNT | Character/byte/locale boundaries, exactly-at-limit, over-limit, empty bullets, punctuation, duplicate keywords | 21, 22, 50 | unit | NOT RUN |
| LC-X-IDEM | Same listing + limit version re-run creates no duplicate results | 22, 54 | integration | NOT RUN |
| LC-X-VER | Limit update creates a new version, requires re-check, preserves prior exports | 21, 22, 23, 54 | integration, e2e (52) | NOT RUN |
| LC-X-NOAMZ | No network request to Amazon. No ranking/compliance claim in any output | 16, 51, 53 | integration | NOT RUN |
| LC-X-SEC | Anonymous/cross-operator cannot read listings, limit sets, results, exports. Worker cannot change limits/keywords/export | 15, 53 | integration | NOT RUN |
| LC-X-LOG | Listing/keyword data absent from logs and URLs | 16, 53 | integration | NOT RUN |
| LC-X-RET | Retention and formula escaping verified | 33, 39, 50 | unit, integration | NOT RUN |
| LC-X-OPS | Staging smoke, isolated restore, one representative listing/limit/keyword/export verification recorded before M3 | 70, 71, 55 | manual + recorded | NOT RUN |

## Decisions and deviations
(empty — add one line per approved decision or deviation, with date, ID and ADR link)
