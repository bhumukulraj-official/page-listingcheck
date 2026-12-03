# Product requirements — ListingCheck

Status: proposed for client confirmation. Budget envelope: ₹30,000. BRD, per-feature behavior and open decisions: `PILOT_SPEC.md`.

## Business need and payer

Sellers and agencies manually check listing titles, bullets and keywords against remembered limits before upload. The buyer is one seller or agency operator; the buyer pays the studio **₹30,000** and pays hosting directly. Today the operator pastes listing copy into a spreadsheet, counts characters and searches for keywords manually. The job is to paste a title, five bullets and keywords, apply stored character limits, show present/missing keywords and export a checklist. The buyer can show a repeatable pre-upload review without connecting to Amazon.

## Users and intended result

- **Seller/agency operator:** the only human role. Pastes listing content/keywords, manages the approved limit set, runs checks and exports.
- **Worker/service:** computes character counts and literal keyword presence; cannot change limits, call Amazon or export.
- **Anonymous/public:** no access. See `PILOT_SPEC.md` for the permission matrix.

## Pilot functional requirements

1. **F1:** Paste a title, exactly five bullets, keywords and an optional ASIN label.
2. **F2:** Apply a client-approved stored limit set with source/version and explicit character/byte/locale counting.
3. **F3:** Show present/missing keywords with matched field/count under the approved literal matching rule.
4. **F4:** Export a versioned checklist with counts/limits, keyword status and source/version disclaimer.

## Main user journey

The operator pastes the listing and keywords, selects the approved limit version and runs the check. The app shows field counts and keyword presence. The operator reviews and exports the checklist. Limit updates create a new version and require re-check. No Amazon API, ASIN lookup, live validation or ranking claim occurs.

Domain lifecycle proposal: `draft → checked → reviewed → exported`.

## Acceptance and success evidence

- Demonstrate F1–F4 using the pass/fail cases in `../engineering/TESTING_STRATEGY.md`; retain sanitized evidence in the handover checklist.
- Prove counting boundaries, exactly-at/over-limit behavior, keyword locale/matching, ASIN label validation and formula-safe export.
- Prove the same listing + limit version is idempotent and a limit update preserves prior exports while requiring re-check.
- No Amazon API, scraping, ASIN lookup, automatic upload, ranking/SEO guarantee or live compliance claim. Agree numeric targets using representative listings before acceptance.

## Dependencies and launch constraints

- The client supplies the authoritative limit source/update owner, keyword matching/locale, ASIN label validation and export format (`PILOT_SPEC.md` §3).
- One operator, one listing per check, one stored limit set/version and one production environment.
- Stored limits are a client-approved snapshot, not a live Amazon rule feed.

## Non-functional baseline

Use HTTPS, server-side secrets, least-privileged operator access, input limits and audit trails for important writes. UI must expose empty/loading/error states, keyboard-accessible controls and mobile-readable checklist screens. Baseline workload is one operator/listing check, not an Amazon integration platform. Availability, response-time and recovery SLAs are not sold at this price.

## Decisions required before build

See `PILOT_SPEC.md` §3. LC-01 through LC-05 are unresolved build/acceptance blockers; LC-06 is a commercial gate.
