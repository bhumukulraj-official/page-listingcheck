# ADR-004 — Deterministic counting/matching and synchronous export

- **Status:** Accepted
- **Context:** The checklist must be predictable and must not imply live Amazon compliance or ranking. One listing per check does not justify a queue or external service.
- **Decision:** Apply the approved character/byte/locale counting rule to the stored limit version. Use literal case-insensitive keyword matching under LC-02 with no stemming, synonyms or translation. Show matched field/count and label missing as “keyword not found”. Generate the approved CSV/JSON/PDF export synchronously with an export ID, version metadata and spreadsheet-formula escaping where applicable.
- **Consequences:** Results are testable and no Amazon data is fetched. Semantic/keyword-ranking claims and live limit updates are excluded. Amazon integration or automated limit feeds require new scope and review.
