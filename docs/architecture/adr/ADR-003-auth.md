# ADR-003 — Single-operator authorization

- **Status:** Accepted
- **Context:** The pilot has one seller/agency operator and no public listing submission, client portal or Amazon account connection.
- **Decision:** Use one maintained operator authentication mechanism with secure sessions and operator-scoped authorization. Worker may count/match but cannot change limits/keywords or export. Every listing, limit set, result and export query checks operator ownership; anonymous access is denied.
- **Consequences:** No public links or multi-user roles are built. The client must own offboarding. Multi-operator or client-sharing features need a new ADR and price.
