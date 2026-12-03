# Deployment, integrations and operations — ListingCheck

Status: **proposed runbook, not a record of an existing deployment**. No source repository, host, database, export storage or production URL exists yet. Runtime: one Next.js full-stack application with server-side listing/limit/matching modules and PostgreSQL. Exact commands and variable names below are proposed and must be pinned to the implementation at M1.

## Client-owned prerequisites

- One Node.js-supported host/managed Next.js environment with HTTPS, one PostgreSQL database and private checklist-export storage if used.
- Client seller/agency supplies the authoritative Amazon limit source, character/byte/locale counting, limit version and update owner (LC-01), keyword matching/locale/duplicate/present-missing semantics (LC-02), optional ASIN label format and label-only boundary (LC-03), export format/fields/disclaimer/retention (LC-04), representative listings/keywords, acceptance signatory and limit-update process.
- No Amazon API, scraper, ASIN lookup, ranking or upload account is required. The client pays hosting/storage directly.

## Provider-specific readiness

There is no live outside provider. Before activation, verify the approved limit source/version, character/byte/locale counting, literal keyword present/missing behavior and export with synthetic listings. Confirm ASIN is only a label and no Amazon call/lookup/ranking/upload occurs. Any future Amazon integration needs a new ADR, integration contract, terms review and scope/price decision.

## Environment separation

Use separate synthetic development, staging and production sellers, databases and export prefixes. Proposed configuration names (final names are implementation-defined and must appear in a redacted `.env.example`):

- `APP_ORIGIN`, `DATABASE_URL`, `SESSION_SECRET` — application origin, PostgreSQL and operator session.
- `LIMIT_SET_VERSION`, `LIMIT_SOURCE_URL`, `LIMIT_COUNTING_MODE`, `LIMIT_LOCALE` — approved stored limits and counting.
- `KEYWORD_MATCH_MODE`, `KEYWORD_LOCALE`, `KEYWORD_DUPLICATE_RULE` — approved matching semantics.
- `ASIN_LABEL_MODE=label_only`, `ASIN_LABEL_PATTERN` — optional label validation without lookup.
- `EXPORT_FORMAT`, `EXPORT_FIELDS`, `EXPORT_STORAGE_DIR` or `EXPORT_BUCKET`, `EXPORT_RETENTION_DAYS`, `BACKUP_RETENTION_DAYS`, `LOG_LEVEL` — private export, retention and sanitized logging.

Never commit real listing/keyword data, seller credentials or session secrets. Use synthetic listings until production retention/access is approved.

## Proposed commands and deployment sequence

1. Pin Node.js and dependencies in the lockfile. Install with `npm ci`, run checks with `npm test` and build with `npm run build`.
2. Provision PostgreSQL and private export storage if used. Back up before migration, then apply the controlled migration (proposed `npx prisma migrate deploy`). Restrict network, database and storage access.
3. Deploy staging with `npm run start` behind HTTPS. Run F1–F4 smoke and failure cases: over-limit title/bullets/keywords, locale/byte-count edge cases, duplicate keywords, invalid ASIN label and unauthorized/failed export.
4. Verify hand-counted limits and literal present/missing keywords for synthetic listings, limit version/update behavior, ASIN label-only behavior and checklist export/disclaimer. Confirm no Amazon API/scraper/lookup call occurs.
5. Deploy production only after client approval. Record version, migration, limit/keyword/export versions and smoke result. Keep the previous release for rollback; schema rollback may require a forward fix or restore.

## Backups, retention and recovery ownership

The client seller/agency owner owns listing/limit/export retention and the client technical contact owns database backups. Proposed baseline until LC-04/LC-05 close: daily encrypted PostgreSQL and private-export backups with seven daily copies, stored separately from production credentials. Restore at least one isolated sample before M3 and after material schema changes. Listing/keyword/limit/export retention and deletion require written agreement. Recovery point/time and acceptable data loss are not sold as an SLA.

## Monitoring and cost control

Observe limit-count/match errors, export failures, limit-version drift, database health and backup age. Alert through one client-approved channel without listing payloads or secrets. No external per-check provider cost exists; hosting/storage spend remains under the client-approved cap.

## Minimal incident runbook

- **Incorrect limits/matching:** stop review/export, preserve limit/keyword versions, obtain seller/agency correction and identify affected listings; never present the checklist as Amazon ranking/approval.
- **Listing/data exposure:** revoke affected sessions/exports, stop public sharing, preserve sanitized evidence and notify the client owner under the approved response process.
- **Bad deploy/migration:** stop writes, compare version/migration, roll back only if schema-compatible; otherwise forward-fix or restore with approval.
- **Database/storage outage:** keep listings unchecked/unexported, preserve retryable state and reconcile export IDs after recovery.

Support contact, production URL, actual commands, health path, observability destination and recovery test results are required at handover and currently **not supplied**.
