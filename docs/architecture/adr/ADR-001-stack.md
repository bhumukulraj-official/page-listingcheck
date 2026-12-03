# ADR-001 — Next.js full-stack application without Amazon integration

- **Status:** Accepted
- **Context:** ListingCheck needs one operator UI for pasted listing content, stored limits, keyword checks and export. The app expressly does not call Amazon or validate a live ASIN.
- **Decision:** Use one maintained Next.js full-stack application with server-side domain modules for input, limit versioning, literal matching and export. Store the client-approved limit snapshot and its source/version. Do not add an Amazon API, scraper or ranking service.
- **Consequences:** One deployment fits ₹30,000 and results are deterministic. The client must own limit updates and accept that the checklist is not a live compliance/ranking check. Amazon integration requires a new ADR and scope/price review.
