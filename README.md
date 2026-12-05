# ListingCheck

**Bounded single-operator pre-upload checker for Amazon product listing copy.**

ListingCheck helps an operator verify draft Amazon listing copy (title + five bullet points) against a **client-approved stored character-limit snapshot**, check **literal whole-phrase keyword presence**, review results, and export a **formula-escaped CSV or canonical JSON checklist** with full snapshot traceability.

> **Important scope notice:** ListingCheck is **not connected to Amazon** (no SP-API, no Seller Central access, no ASIN lookup, no live scraping). Stored limit sets are manually entered snapshots — checks do **not** guarantee Amazon compliance, acceptance, indexing, or ranking.

---

## Core Capabilities (F1–F4)

| Feature | Summary |
|---|---|
| **F1 · Listing Draft Intake** | Paste title, 5 separate bullet slots (empty bullets allowed), target keywords (case-insensitive deduplication), and optional label-only ASIN reference (`^[A-Z0-9]{10}$`). Inputs are never truncated silently. |
| **F2 · Stored Limit-Set Counting** | Create immutable versioned limit sets (`draft` → `approved` → `superseded`) with source citation, effective date, optional display-only `https://` reference URL, and NFC-normalized `code_points` or `utf8_bytes` counting (`1..5000`). |
| **F3 · Literal Keyword Matching** | Deterministic, linear-time case-insensitive literal whole-phrase matcher (`indexOf`, zero dynamic `RegExp`, zero ReDoS). Reports `Present` (matched field + count) or `Keyword not found` — no stemming, synonyms, translation, or SEO score. |
| **F4 · Checklist Export** | Gated behind explicit operator review (`draft → checked → reviewed → exported`). Generates atomic, advisory-locked sequential exports (`EXP-YYYY-NNNN`) in RFC 4180 formula-escaped **CSV** or canonical **JSON**, stored in a private directory outside `public/` (`0700`/`0600`) with SHA-256 integrity verification on authenticated download. |
| **Privacy & Ops** | CLI-only operator provisioning (Argon2id, stdin/TTY passwords), encrypted `HttpOnly` sessions + CSRF, metadata-only audit log (`LC-X-LOG`), DPDP access export (`GET /api/privacy/export`), and dry-run-by-default retention purge & workspace erasure CLIs (`--confirm-production` guard). |

---

## Quick Start (Local Development)

Prerequisites: **Node.js `20.19+` (`<21`)**, **npm `10+`**, **PostgreSQL `17`**.

```bash
cp .env.example .env
# Edit .env with your local DATABASE_URL, 32+ char SESSION_SECRET, and LIMIT_SOURCE_URL

npm ci
npx prisma generate
npx prisma migrate deploy
npm run db:seed          # Synthetic local/staging fixtures ONLY — never run in production
npm run dev              # http://localhost:3000
```

See **`docs/README-DEV.md`** for full developer setup details and **`docs/operations/RUNBOOK.md`** for production operations.

### Synthetic Demo Accounts (Local / Staging Only)
- **Workspace A (`biz_synth_alpha_0001`):** `operator-a@synth.example.invalid`
- **Workspace B (`biz_synth_bravo_0002`):** `operator-b@synth.example.invalid`

*(Synthetic local seed passwords are defined in `prisma/seed.ts`. Provision real accounts via `npm run operator:manage -- create`; never seed synthetic accounts into production.)*

---

## Verification & Quality Scripts

```bash
npm run format:check       # Prettier formatting check
npm run typecheck          # TypeScript strict check (tsc --noEmit)
npm run lint               # ESLint (zero errors/warnings)
npm test                   # Unit, component & CI guardrail tests (Vitest)
npm run test:integration   # Real PostgreSQL integration tests (Vitest)
npm run test:security      # Negative OWASP ASVS / authz / CSRF / privacy tests
npm run test:concurrency   # Concurrency, advisory lock & storage failure tests
npm run test:e2e           # Playwright Chromium acceptance + axe-core WCAG 2.2 AA
npm run build              # Production Next.js build
npm run audit              # npm audit --audit-level=high
```

---

## Key Documentation

- **Architecture & ADR:** `docs/architecture/AS-BUILT.md` · `docs/architecture/adr/ADR-005-check-run-snapshots.md`
- **Test Evidence Register:** `docs/engineering/TEST_EVIDENCE.md`
- **Privacy & Retention Inventory:** `docs/handover/DATA_INVENTORY.md`
- **Handover Pack:** `docs/handover/HANDOVER-PACK.md`
- **Operations & Drills:** `docs/operations/RUNBOOK.md` · `docs/operations/STAGING-RECORD.md` · `docs/operations/RESTORE-DRILL.md`
- **Project State & Reviews:** `ai-prompts/_state/SPEC-LOCK.md` · `ai-prompts/_state/PROGRESS.md` · `ai-prompts/_state/DEPENDENCY-AUDIT.md` · `ai-prompts/_state/RELEASE-GATE-AUDIT.md`
