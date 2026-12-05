# Client Handover Pack — ListingCheck Pilot

**Date:** 2026-12-04  
**Repository:** `/home/user/page-listingcheck` (`main`, clean working tree)  
**Pilot Status:** Engineering build, automated test suite (104/104 pass), security/supply-chain reviews, local staging smoke, and isolated `pg_dump` restore drill complete. Pending human-only commercial/signatory & external HTTPS hosting steps listed in Section 4.  
**AI assistance recorded per `docs/operations/CHANGE_LOG.md`:** `Arena.ai Agent Mode`

---

## 1. Delivered Artifact Index

| Category | Path | Purpose |
|---|---|---|
| Application source | `src/` | Next.js 16 App Router UI + API routes + domain engines (F1–F4, privacy, health) |
| Database schema & migrations | `prisma/schema.prisma`, `prisma/migrations/20261204000001_init_listingcheck/{migration,down}.sql` | 12 scoped tables, reversible migration |
| Synthetic seed data | `prisma/seed.ts` | Non-production synthetic test data only (`@synth.example.invalid`, `SYNTH-2026.1`) |
| Operator & privacy CLIs | `scripts/create-operator.ts`, `scripts/retention-purge.ts`, `scripts/erase-operator.ts` | Account management, dry-run/apply retention purge, workspace erasure |
| CI & guardrails | `.github/workflows/ci.yml`, `scripts/ci/*.mjs` | SHA-pinned CI workflow, secret/invisible-char/test-integrity/protected-file/commit checks |
| Developer guide | `docs/README-DEV.md`, `README.md`, `.env.example` | Local setup, env vars, commands |
| As-built architecture & ADR | `docs/architecture/AS-BUILT.md`, `docs/architecture/adr/ADR-005-check-run-snapshots.md` | Module map, schema, state machine, snapshot ADR |
| Test evidence register | `docs/engineering/TEST_EVIDENCE.md` | Full matrix across `LC-F1..LC-F4`, `LC-X-*` (24 files, 104/104 pass, axe-core, perf) |
| Data inventory & DPDP hooks | `docs/handover/DATA_INVENTORY.md` | PII & draft copy inventory, retention defaults, access/erasure hooks |
| Operations & restore proof | `docs/operations/RUNBOOK.md`, `docs/operations/STAGING-RECORD.md`, `docs/operations/RESTORE-DRILL.md` | Pre-start checks, deploy/rollback, incident guide, staging smoke, 516ms restore drill |
| Lock & review records | `ai-prompts/_state/{SPEC-LOCK,PLAN,PROGRESS,REVIEW-60-SELF,REVIEW-61-SECURITY,REVIEW-62-INDEPENDENT,DEPENDENCY-AUDIT,RELEASE-GATE-AUDIT}.md` | Full specification lock, progress, security/independent/license reviews, M3 gate |

---

## 2. How to Verify Locally (Reproducible Commands)
```bash
npm ci
npx prisma generate
npx prisma migrate deploy
npm run format:check
npm run typecheck
npm run lint
npm test                   # 10 files, 50 unit/component/CI tests
npm run test:integration   # 12 files, 51 PostgreSQL integration tests
npm run build              # 22 production routes
npm run test:e2e           # 2 Playwright Chromium files (acceptance + axe-core WCAG 2.2 AA)
npm run audit              # 0 vulnerabilities (prod & dev)
```

---

## 3. Source & Access Transfer Checklist
- [ ] Transfer Git repository ownership / branch protection (`main`, require CI green & PR review per `.github/CODEOWNERS`).
- [ ] Confirm zero secrets exist in Git history (`node scripts/ci/check-secrets.mjs`).
- [ ] Deliver dependency & weak-copyleft notices (`ai-prompts/_state/DEPENDENCY-AUDIT.md` — `@axe-core/playwright`/`axe-core`/`lightningcss` `MPL-2.0` dev-only; optional `@img/sharp*` `LGPL-3.0-or-later`).
- [ ] Client creates fresh production `SESSION_SECRET`, PostgreSQL credentials, and external TLS domain (never reuse local dev/staging values).
- [ ] Operator creates first real account via `npm run operator:manage -- create` (stdin/TTY password) and **never** runs `prisma/seed.ts` in production.
- [ ] Operator enters and approves client's real Amazon category limit-set snapshot in `/limits` (replacing synthetic `SYNTH-2026.1`).

---

## 4. Open Client / Human-Only Decisions Required Before M3 Go-Live

| Ref | Item | Provisional Default in Code | Action Required |
|---|---|---|---|
| `LC-01` | Real Amazon category character limits & counting mode (`code_points` vs `utf8_bytes`) | `SYNTH-2026.1` (`title=120`, `bullet_1..5=200`, `code_points`) | Client supplies & approves authoritative category snapshot |
| `LC-04` | Final production retention windows (`EXPORT_RETENTION_DAYS`, `LISTING_RETENTION_DAYS`, `AUDIT_RETENTION_DAYS`, `BACKUP_RETENTION_DAYS`) | `30` / `90` / `90` / `7` days (configurable via env/CLI flags) | Written client sign-off + legal review under DPDP Act 2023 |
| `LC-05` | Real non-sensitive acceptance fixtures | Synthetic `FIX-SYNTH-01..05` | Client validates 1 representative real listing on external staging |
| `LC-06` | Commercial terms (provisional ₹30,000), IP/source licensing, named acceptance signatory | `OPEN` | Written signatory execution |
| `OPS-01` | External HTTPS staging & production hosting + scheduled encrypted backups | Local PostgreSQL 17.12 staging drill completed (`STAGING-RECORD.md`) | Provision cloud/VPS host, TLS, reverse proxy, cron backups, re-run restore drill |
| `REV-01` | Independent human code review & manual screen-reader / Excel CSV verification | Cold-reader & axe-core checks complete | Separate human reviewer signs off PR + checks downloaded CSV in Excel/LibreOffice |

---

## 5. Security & Legal Disclaimers Preserved in Handover
- ListingCheck is **not connected to Amazon** and does **not** certify Amazon compliance, catalog acceptance, search indexing, or ranking performance.
- Every UI result, CSV export, and JSON export carries the limit-set version, source citation, counting rule, effective date, and non-compliance disclaimer.
- `docs/handover/DATA_INVENTORY.md` documents technical DPDP controls; formal statutory compliance determination rests with qualified legal counsel.
