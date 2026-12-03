# Testing and acceptance — ListingCheck

Proposed plan; **no tests have been executed and no acceptance passed**.

## Feature traceability
| Test / requirement | Scenario | Expected evidence |
|---|---|---|
| AT-01 / F1 | Paste a title, five bullets, and a keyword list. ASIN is a label only | Approved fixture exercises the workflow; operator verifies persisted result or exported artifact, correct permission and a clear error for invalid input. |
| AT-02 / F2 | Count characters against the title and bullet limits stored in the app | Approved fixture exercises the workflow; operator verifies persisted result or exported artifact, correct permission and a clear error for invalid input. |
| AT-03 / F3 | Show which keywords are present and which are missing | Approved fixture exercises the workflow; operator verifies persisted result or exported artifact, correct permission and a clear error for invalid input. |
| AT-04 / F4 | Export the checklist. Nothing is published to Amazon | Approved fixture exercises the workflow; operator verifies persisted result or exported artifact, correct permission and a clear error for invalid input. |

## Domain-specific review
- Verify the exact sequence `pasted → checked → exported` on approved fixtures, including a rejected/failed branch; record actual transition guards in implementation tests.
- Validate the entity relationships in ARCHITECTURE.md: deleting or editing one listing cannot corrupt its saved checklist; archived records follow the agreed retention policy.
- Review each product-specific constraint below with a named business owner, not only a developer:
- The app does not call Amazon and does not rewrite copy.
- Length limits are constants in the app and must be checked against Amazon's current help page before a client relies on them.
- A+ content and listing publish are out of this preview.

## Automated checks before release
- Unit: validation boundaries, state guards, deterministic totals/rules and timezone-sensitive dates. Financial units must survive save/read/export without a 100x error.
- Integration: DB constraints, provider sandbox request/response mapping, denied OAuth scope, timeout/rate limit and expired credentials. No mock-only “production ready” claim.
- Retry/concurrency: resend one input/event twice, crash after persistence and retry, then prove no duplicate irreversible action. Test concurrent requests to a scarce slot/stock/ticket when applicable.
- Access control: anonymous user denied on private routes; user A cannot read/update user B objects; operator access cannot disclose secrets. Worker-only configuration permissions tested instead of irrelevant signup tests.
- Abuse: oversize/malformed upload, injected HTML/script, invalid webhook signature and unsafe URLs where those surfaces exist.
- End-to-end: approved fixture through F1–F4 to final visible artifact/history; UI loading/empty/error/retry states and keyboard/mobile checks where UI exists.

## Operational acceptance
Deploy staging, run smoke test, restore backup into isolated storage/database and verify one representative record/artifact. Validate error notifications without posting private data. Record tested provider sandbox versus production clearly, with consent for any production test transaction.

## Release gate / evidence register
No unresolved critical/high security or data-loss defects; business owner approves F1–F4 and exclusions. Record test ID, fixture, environment, result, timestamp, sanitized screenshot/log and reviewer in the actual handover. All current results are **NOT RUN**. Numeric load/accuracy targets require agreed representative samples; no benchmark is invented here.
