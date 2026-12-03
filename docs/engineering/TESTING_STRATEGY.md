# Testing and acceptance — ListingCheck

Status: **cases defined; execution not yet recorded**. Use approved synthetic listings, limit sets and keywords. Every case needs fixture, environment, result, timestamp, reviewer and sanitized evidence.

## Feature acceptance cases

| ID | Feature | Pass case | Fail case |
|---|---|---|---|
| LC-F1-P / LC-F1-F | Listing intake | **Pass:** the operator saves a title, five bullets, keywords and optional valid ASIN label with a limit-set version. | **Fail:** overlong input, missing bullet slots or invalid ASIN label leaves the draft unvalidated without silent truncation; worker/anonymous cannot edit; cross-operator access is denied. |
| LC-F2-P / LC-F2-F | Character limits | **Pass:** each field shows the expected count/limit/pass status under the approved counting rule and source/version. | **Fail:** missing/invalid limit set leaves the check incomplete; no live Amazon rule is implied; worker/anonymous cannot change limits; cross-operator limit sets are denied. |
| LC-F3-P / LC-F3-F | Keyword presence | **Pass:** each keyword shows present/missing, matched field and count under the literal locale rule. | **Fail:** no stemming/synonym/translation/ranking claim occurs; invalid input is retryable; missing is labelled “keyword not found”; worker cannot edit keywords; cross-operator results are denied. |
| LC-F4-P / LC-F4-F | Checklist export | **Pass:** the approved export contains field counts/limits, keyword status, ASIN label, timestamp and limit source/version disclaimer. | **Fail:** no completed check is a true empty state; export failure is retryable and leaves the check unchanged; anonymous/cross-operator export is denied; formula cells are escaped where applicable. |

## Counting, matching and version checks

- Verify every transition in `PILOT_SPEC.md` §"State and action rules", including edits, re-check and failed export.
- Test character/byte/locale boundaries, exactly-at-limit, over-limit, empty bullets, punctuation and duplicate keywords.
- Re-run the same listing + limit version and confirm no duplicate results; a limit update creates a new version and preserves prior exports.
- Confirm no network request to Amazon occurs and no result claims ranking/compliance.

## Security and operational checks

- Anonymous/cross-operator users cannot read listings, limit sets, results or exports; worker cannot change limits/keywords/export.
- Listing/keyword data is absent from logs/public URLs; retention and formula escaping are verified.
- Staging smoke, backup restore and one representative listing/limit/keyword/export verification are recorded before M3.

## Release gate / evidence register

No unresolved critical/high security, cross-operator access, counting-integrity or data-loss defect is accepted. The operator approves F1–F4, limit source/counting/matching/export rules and exclusions. All current results are **NOT RUN**.

| Evidence item | Required record |
|---|---|
| Test execution | Test ID, fixture ID, environment, result, timestamp and reviewer |
| Counting/matching evidence | Listing/limit version, expected vs actual counts and keyword status |
| Export evidence | Export ID, format/fields, disclaimer and retry result |
| Handover | Accepted limitations, limit-update owner and client signatory |
