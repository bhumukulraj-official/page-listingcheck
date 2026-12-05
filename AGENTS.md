# AGENTS — ListingCheck rules

Always-on repository rules copied from `ai-prompts/01-AGENT-RULES.md` with verified commands filled in from `package.json`. Changing this file is a protected-file change.

## Product and stack
- **ListingCheck** is a single-operator pre-upload checker for Amazon listing copy. The operator pastes a title, exactly five bullets, a keyword list and an optional ASIN label. The app counts characters against a client-approved stored limit set, shows literal keyword present/missing results and exports a checklist. It never calls Amazon, never rewrites copy, never claims compliance, ranking or SEO benefit.
- Stack (`docs/architecture/adr/ADR-001-stack.md`, `ADR-002-data.md`, `ai-prompts/_state/SPEC-LOCK.md`): Next.js 16 App Router (TypeScript strict), React 19, PostgreSQL 17, Prisma 6.12, Node.js 20 LTS, npm with committed `package-lock.json`, `argon2`, `iron-session`, `zod`, `vitest`, `fast-check`, `@playwright/test`, `@axe-core/playwright`.
- Lifecycle: `draft -> checked -> reviewed -> exported` (`docs/product/PILOT_SPEC.md`, "State and action rules").

## Doc map
| Need | Read |
|---|---|
| Feature behaviour F1–F4, roles, open decisions LC-01…LC-06 | `docs/product/PILOT_SPEC.md` |
| Scope fence, exclusions, milestones M1–M3 | `docs/product/SCOPE.md` |
| Modules, data model, invariants, security model | `docs/architecture/ARCHITECTURE.md`, `adr/ADR-001…004` |
| Acceptance cases, evidence register | `docs/engineering/TESTING_STRATEGY.md`, `docs/engineering/TEST_EVIDENCE.md` |
| Env names, deploy order, backups, incidents | `docs/operations/DEPLOYMENT.md` |
| Handover evidence | `docs/handover/HANDOVER.md` |
| Long-form standards | `ai-prompts/02-STANDARDS.md` |
| Spec decisions, plan, progress | `ai-prompts/_state/SPEC-LOCK.md`, `PLAN.md`, `PROGRESS.md` |

## Commands (from `package.json`)
- Install (clean lockfile): `npm ci`
- Development server: `npm run dev`
- Production build / start: `npm run build` / `npm run start`
- Prisma generate / deploy migrations / synthetic seed: `npm run db:generate` / `npm run db:migrate:deploy` / `npm run db:seed`
- Format / format check: `npm run format` / `npm run format:check`
- Lint / typecheck: `npm run lint` / `npm run typecheck`
- Tests (unit + component + CI scripts): `npm test`
- Integration tests (real PostgreSQL): `npm run test:integration`
- Negative / security tests: `npm run test:security`
- Concurrency / idempotency tests: `npm run test:concurrency`
- Full Vitest suite / unit coverage: `npm run test:all` / `npm run test:coverage`
- E2E acceptance journeys (Playwright): `npm run test:e2e`
- Vulnerability audit: `npm run audit`
- One-off admin CLIs: `npm run operator:manage`, `npm run privacy:purge`, `npm run privacy:erase`

## Code quality
- Mirror the nearest existing code and the F1 golden example (`src/lib/listing/`).
- Use domain words: `listing`, `limitSet`, `limitRule`, `keyword`, `fieldResult`, `keywordResult`, `checkRun`, `exportBatch`, `operator`. Avoid `data`, `item`, `manager`, `helper`, `utils`.
- Small functions, plain data. Counting, matching, escaping, and state transitions are pure functions in domain modules. Route handlers stay thin: verify CSRF, authorize, parse, call domain service, map result.
- No abstraction for a single use. No `any`, casts, or `!` unless commented why.
- Comment only the non-obvious why with a case ID where useful. No narration, banners, commented-out code, emojis, TODOs without an issue ID, or AI mentions in code or comments.
- Small diffs, Conventional Commits 1.0.0. Only synthetic data in code, fixtures, logs, and seeds.
- Test names state behaviour and embed case IDs (`LC-F1-P`, `LC-X-SEC`, etc.). Never skip, delete, or weaken a test.

## Do not build (hard fence, `docs/product/SCOPE.md`)
Amazon SP-API or any Amazon call, scraping, ASIN lookup or live validation, automatic listing upload or publish, copy rewriting or generation, ranking or SEO guarantee or prediction, keyword intelligence or volume data, stemming/synonyms/translation, A+ content, asset production, native mobile apps, multi-operator or client-sharing features, public links, enterprise multi-tenancy, data migration, queues or workers, payments, 24/7 support tooling, any LLM or model API.

## Security and privacy non-negotiables
- Every query and mutation checks operator ownership (`businessId`) on the server. Anonymous is denied everywhere except login and health probes. The internal `worker` actor may read, count, and match only.
- Listing text, keywords, and ASIN labels never appear in logs, URLs, error messages, or `AuditEntry` rows.
- Secrets only from environment variables, validated at startup. `.env.example` holds fake values only.
- Parameterised queries only. Spreadsheet-formula escaping on every exported cell.
- Results always carry the limit source, version, and effective date. Missing keyword text is `"Keyword not found"`. Never say `"compliant"`, `"approved by Amazon"`, `"will rank"`, or `"SEO score"`.
- Zero outbound HTTP requests to Amazon. `LIMIT_SOURCE_URL` is display-only and never fetched.

## Protected files
`AGENTS.md`, `.cursor/rules/`, `.github/workflows/`, `Dockerfile` and compose files, `package.json` scripts (`postinstall`, `prepare`, `prebuild`), `package-lock.json` outside an approved dependency change, tsconfig/eslint/prettier/test config, `.env*` (except `.env.example` at scaffold), applied migrations under `prisma/migrations/`, existing tests (add only), existing files under `docs/` and `internal-files/`.
