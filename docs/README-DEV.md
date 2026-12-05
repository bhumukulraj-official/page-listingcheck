# Developer guide — ListingCheck

All commands below match `package.json` scripts. Copy `.env.example` to `.env` locally with synthetic values before running database or server commands. Never commit `.env*` files.

## Prerequisites
- Node.js `20.x` LTS (`>=20.0.0 <21.0.0`)
- npm `10.x`
- PostgreSQL `17` (local disposable databases for dev, test, staging)

## Commands
| Task | Command |
|---|---|
| Clean install from lockfile | `npm ci` |
| Generate Prisma client | `npm run db:generate` |
| Apply migrations | `npm run db:migrate:deploy` |
| Load synthetic seed (refuses production) | `npm run db:seed` |
| Start dev server (`0.0.0.0:3000`) | `npm run dev` |
| Build production bundle | `npm run build` |
| Start production server (`0.0.0.0:3000`) | `npm run start` |
| Format check / write | `npm run format:check` / `npm run format` |
| Lint | `npm run lint` |
| Typecheck | `npm run typecheck` |
| Fast test suite (unit, component, CI scripts) | `npm test` |
| Integration tests (real PostgreSQL) | `npm run test:integration` |
| Security & negative tests | `npm run test:security` |
| Concurrency & idempotency tests | `npm run test:concurrency` |
| Unit branch coverage | `npm run test:coverage` |
| E2E Playwright tests | `npm run test:e2e` |
| Dependency vulnerability audit | `npm run audit` |
| Create / reset / deactivate operator | `npm run operator:manage` |
| Retention purge (dry-run default) | `npm run privacy:purge` |
| Operator data export / erase (dry-run default) | `npm run privacy:erase` |

## Network guard
Automated tests load `tests/setup/network-guard.ts`, which blocks outbound `fetch`, `http.request`, and `https.request` calls to non-loopback hosts. `LIMIT_SOURCE_URL` is strictly display metadata and is never fetched.
