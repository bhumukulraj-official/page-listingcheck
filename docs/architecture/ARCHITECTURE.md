# Architecture — ListingCheck

Status: proposed minimal design for the ₹30,000 bounded pilot. No source code, migrations or runtime behavior is claimed to exist. Decision records are in `adr/`.

## Deployment shape and modules

**One Next.js full-stack application with server-side domain modules.** Modules: operator identity → listing/keyword intake → versioned stored limit set → character counting → literal keyword matching → review → checklist export → audit. Every mutation passes server-side validation and operator-scope authorization. No Amazon API, scraper, ASIN lookup, ranking or upload module exists.

Data flow: pasted title/five bullets/keywords + approved limit version → counts and keyword results → operator review → export. All operations are synchronous and idempotent by listing + limit version. Limit updates create a new version and require re-check; no live Amazon call occurs.

## Conceptual data model and access

- `ListingCheck(id,businessId,title,bullets,asinLabel,status,limitSetVersion,createdAt)` — Operator read/write; Worker read.
- `LimitSet(id,businessId,version,source,effectiveDate,countingRule,status,approvedBy)` — Operator read/write/approve; Worker read.
- `LimitRule(id,limitSetId,field,limitValue)` — Operator read/write; Worker read.
- `Keyword(id,listingCheckId,value,normalizedValue)` — Operator read/write; Worker read.
- `KeywordResult(id,listingCheckId,keywordId,limitSetVersion,status,matchedField,matchCount)` — Operator read; Worker create. Unique check + keyword + limit version.
- `FieldResult(id,listingCheckId,field,count,limitValue,status)` — Operator read; Worker create.
- `ExportBatch(id,listingCheckId,limitSetVersion,exportNumber,format,status,fileKey,createdAt)` — Operator read/create; Worker render. Unique export ID/number.
- `AuditEntry(actor,action,resource,timestamp,outcome)` — Operator read; service append.

All entities carry stable IDs, business scope and created/updated timestamps. Checks/exports retain the listing, keyword and limit-set versions. Exact constraints/retention are implemented after LC-01 to LC-05 close.

## State flow and invariants

`draft → checked → reviewed → exported`

- Valid input and limit set: `draft → checked` after counts/keyword evaluation; invalid input remains `draft` with field errors.
- Operator review: `checked → reviewed`; editing listing, keywords or limit version requires re-check and preserves prior results.
- Successful export: `reviewed → exported`; failed export leaves `reviewed` and a retryable export.
- Re-running the same listing + limit-set version is idempotent and does not duplicate results; a new version preserves prior export evidence.
- No state transition calls Amazon or changes a live listing.

Reject invalid transitions and stale versions. A failed check/export leaves the prior state unchanged and visible for retry.

## Security and privacy model

- Single-operator scope. Every listing, limit set, result and export query checks operator ownership; anonymous access is denied.
- Use one maintained operator auth mechanism with secure sessions. Worker may count/match but cannot change limits/keywords or export.
- Validate title/bullets/keywords, ASIN label, limit versions and export fields; parameterize database access. Escape spreadsheet formulas where applicable.
- Record audit for limit changes, checks, exports and denied attempts. Keep listing/keyword data out of logs/public URLs.
- Use synthetic listings until production approval. Agree retention/backup and the limit-update owner before real listing content.

## Product-specific safety / design decisions

- Stored limits are a client-approved snapshot with source/version, not a live Amazon rule feed.
- Keyword matching is literal under LC-02; missing means “keyword not found”, not a ranking prediction.
- ASIN is an optional label only; no ASIN lookup or live listing validation occurs.
- No result claims Amazon compliance, ranking or SEO improvement.

These decisions are recorded with Status, Context, Decision and Consequences in `adr/`.
