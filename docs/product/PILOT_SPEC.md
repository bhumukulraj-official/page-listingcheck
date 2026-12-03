# Pilot specification — ListingCheck

Status: **Proposed for client confirmation**. Price: **₹30,000**. Buyer: Amazon seller / listing agency operator. This file supplies the BRD, FRD-level behavior and open-decision register. `PRD.md` remains the feature source; `SCOPE.md` remains the commercial boundary.

## 1. Business requirements (BRD)

### Business need, payer and current workflow

Sellers and agencies manually check listing titles, bullets and keywords against remembered limits before upload. The buyer is one seller or agency operator; the buyer pays the studio **₹30,000** and pays hosting directly. Today the operator pastes listing copy into a spreadsheet, counts characters and searches for keywords manually. The job is to paste a title, five bullets and keywords, apply stored character limits, show present/missing keywords and export a checklist. The buyer can show a repeatable pre-upload review without connecting to Amazon. Success means F1–F4 pass, counts/limits are deterministic, keyword matching is explicit and no claim of Amazon compliance, ranking or live validation is made.

Current cost baseline to confirm before M1: listings checked per month, minutes per listing, upload rework/rejection frequency and current checklist/tool spend. No numeric time saving or listing-performance claim is made.

### Constraints and assumptions

One operator, one listing per check, one stored limit set/version and one production environment. No Amazon API, scraping, ASIN lookup, ranking/SEO guarantee or automatic listing upload. The client supplies the authoritative limit source/update owner, keyword matching/locale, ASIN label validation and export format. Stored limits are a client-approved snapshot, not a live Amazon rule feed.

## 2. FRD-level behavior

### Roles and permissions

- **Seller/agency operator:** the only human role. Pastes listing content/keywords, manages the approved limit set, runs checks and exports.
- **Worker/service:** computes character counts and literal keyword presence; cannot change limits, call Amazon or export without operator action.
- **Anonymous/public:** no access to listings, keywords, limit sets or exports.

### F1 — Paste title, five bullets and keywords

- **Actor:** Operator.
- **Input:** listing title, exactly five bullet fields, keyword list and optional ASIN label.
- **Output:** `ListingCheck` draft with source text, keyword list and limit-set version.
- **Validation:** title/bullet/keyword length and count limits, five bullet slots and optional ASIN label format under LC-03; no Amazon call.
- **Empty state:** no listing shows paste fields and no check/export action.
- **Error state:** overlong input or invalid ASIN label leaves the draft unvalidated and shows field errors without silently truncating.
- **Permission failure:** worker/anonymous cannot create/edit or read another operator's listing.

### F2 — Apply stored character limits

- **Actor:** Operator approves limits; worker counts.
- **Input:** title/bullets and the stored limit set with source/version/effective date.
- **Output:** per-field character count, limit and pass/over-limit status.
- **Validation:** counting rule (characters/bytes/locale) is LC-01; only the approved limit version is used; source/version is shown with results.
- **Empty state:** no approved limit set shows a configuration blocker and no compliance result.
- **Error state:** missing/invalid limit leaves the check incomplete and shows a retryable configuration error.
- **Permission failure:** worker/anonymous cannot change limits; cross-operator limit sets are denied.

### F3 — Show present/missing keywords

- **Actor:** Worker computes; operator reviews.
- **Input:** title/bullets and keyword list with LC-02 matching/locale rule.
- **Output:** `KeywordResult` per keyword with present/missing, matched field and count.
- **Validation:** literal case-insensitive matching under LC-02, no stemming/synonyms/translation; missing means “keyword not found”, not a ranking prediction.
- **Empty state:** no keywords shows a true empty result and a configuration action.
- **Error state:** invalid keyword/matching input leaves the check incomplete and retryable; no result is fabricated.
- **Permission failure:** worker cannot edit keywords; anonymous/cross-operator results are denied.

### F4 — Export checklist

- **Actor:** Operator.
- **Input:** checked listing, limit-set version, keyword results and approved export format.
- **Output:** CSV/JSON/PDF checklist (LC-04) with field counts/limits, keyword status, ASIN label, timestamp and source/version disclaimer.
- **Validation:** only the operator's listing is exported; fields are bounded and formula-escaped where applicable; export is idempotent by export ID.
- **Empty state:** no completed check produces a true empty export state.
- **Error state:** export failure is visible/retryable and does not alter the check.
- **Permission failure:** anonymous/cross-operator export is denied.

### State and action rules

`draft → checked → reviewed → exported`

- Valid input and limit set: `draft → checked` after counts/keyword evaluation; invalid input remains `draft` with field errors.
- Operator marks review complete: `checked → reviewed`; editing listing, keywords or limit version requires re-check and preserves prior results.
- Successful export: `reviewed → exported`; failed export leaves `reviewed` and a retryable export.
- Re-running the same listing + limit-set version is idempotent and does not duplicate results; a new version preserves prior export evidence.
- No state transition calls Amazon or changes a live listing.

## 3. Open decisions

| ID | Decision | Owner | Status | Due gate / build impact |
|---|---|---|---|---|
| LC-01 | Authoritative Amazon limit source, character/byte/locale counting, limit version and update owner | Client seller/agency + Studio lead | **Open — blocker** | M1; blocks F1/F2 |
| LC-02 | Keyword matching/locale, duplicate handling and present/missing semantics | Client seller/agency | **Open — blocker** | M1; blocks F3 |
| LC-03 | Optional ASIN label format and whether it is only a label, not a lookup | Client seller/agency | **Open — blocker** | M1; blocks F1 |
| LC-04 | Export format, fields, disclaimer and retention | Client seller/agency | **Open — blocker** | M2; blocks F4 |
| LC-05 | Representative listings/keywords, acceptance signatory and limit-update process | Client owner | **Open — blocker** | M2/M3; blocks acceptance |
| LC-06 | Tax treatment, revisions, warranty/support/cancellation/IP | Studio lead + Client owner | **Open — commercial gate** | Blocks quote/contract |

Unresolved limits, matching, ASIN label, export and acceptance-owner items must be closed before a development prompt is treated as build-ready.
