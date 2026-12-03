# ADR-002 — PostgreSQL with versioned limits and checks

- **Status:** Accepted
- **Context:** Character counts and keyword results must be reproducible from the exact listing and limit set, and exports must not change silently when limits are updated.
- **Decision:** Use PostgreSQL for `ListingCheck`, `LimitSet`, `LimitRule`, `Keyword`, `KeywordResult`, `ExportBatch` and `AuditEntry`. Store limit source/version/effective date and the listing/keyword snapshot with each check/export. Enforce operator scope and unique check + limit version + keyword results; use unique export IDs.
- **Consequences:** Results and exports are auditable and limit updates require a new check version. The client must approve retention and limit ownership. Exact constraints/indexes are set after LC-01 to LC-04 close.
