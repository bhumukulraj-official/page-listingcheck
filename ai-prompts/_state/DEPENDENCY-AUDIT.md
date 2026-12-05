# Stage 63 — Supply-Chain & License Audit

**Date:** 2026-12-04  
**Lockfile:** `package-lock.json` (lockfileVersion 3, deterministic `npm ci`)  
**Audit commands run:** `npm audit --omit=dev --json` and `npm audit --json`  
**Result:** **0 vulnerabilities** (`info: 0, low: 0, moderate: 0, high: 0, critical: 0`) across both production and full dependency trees.  
**Exact pinning:** **26 / 26** direct dependencies pinned without `^`, `~`, `*`, or range operators.

---

## 1. Direct Dependencies Inventory

> Note: Exact weekly download figures & first-published dates require live npm registry lookups and should be re-checked during human M3 review if registry policy requires dated snapshots; every package below is a mature, mainstream ecosystem package pinned cleanly in `package-lock.json`.

### 1.1 Runtime Dependencies (`dependencies` — 8 packages)

| Package | Version | Registry Link | License (SPDX) | Scope | Purpose | Audit CVEs | Verdict |
|---|---|---|---|---|---|---:|---|
| `next` | `16.5.0` | https://www.npmjs.com/package/next | `MIT` | Runtime | Full-stack React App Router web framework & API route handlers | 0 | **OK** |
| `react` | `19.3.1` | https://www.npmjs.com/package/react | `MIT` | Runtime | UI component library | 0 | **OK** |
| `react-dom` | `19.3.1` | https://www.npmjs.com/package/react-dom | `MIT` | Runtime | DOM & server-side React renderer | 0 | **OK** |
| `@prisma/client` | `6.12.0` | https://www.npmjs.com/package/@prisma/client | `Apache-2.0` | Runtime | Type-safe parameterised PostgreSQL client (pinned to `6.12.0` to avoid `GHSA-7589-6fvf-x4pw` via `effect <=3.22.0` in Prisma >=6.13.0) | 0 | **OK** |
| `pg` | `8.23.1` | https://www.npmjs.com/package/pg | `MIT` | Runtime | PostgreSQL driver | 0 | **OK** |
| `zod` | `4.6.7` | https://www.npmjs.com/package/zod | `MIT` | Runtime | Strict runtime schema & environment validation | 0 | **OK** |
| `argon2` | `0.45.2` | https://www.npmjs.com/package/argon2 | `MIT` | Runtime | Memory-hard Argon2id password hashing (native binding) | 0 | **OK** |
| `iron-session` | `8.0.4` | https://www.npmjs.com/package/iron-session | `MIT` | Runtime | Authenticated encryption (`sealData`/`unsealData`) for `HttpOnly` session cookie | 0 | **OK** |

### 1.2 Development Dependencies (`devDependencies` — 18 packages)

| Package | Version | Registry Link | License (SPDX) | Scope | Purpose | Audit CVEs | Verdict |
|---|---|---|---|---|---|---:|---|
| `typescript` | `5.9.3` | https://www.npmjs.com/package/typescript | `Apache-2.0` | Dev | Static type checking | 0 | **OK** |
| `prisma` | `6.12.0` | https://www.npmjs.com/package/prisma | `Apache-2.0` | Dev / CLI | Schema migration & client generation | 0 | **OK** |
| `tsx` | `4.23.15` | https://www.npmjs.com/package/tsx | `MIT` | Dev / CLI | Runs TypeScript ops scripts (`create-operator`, `retention-purge`, `erase-operator`, `seed`) | 0 | **OK** |
| `eslint` | `10.16.0` | https://www.npmjs.com/package/eslint | `MIT` | Dev | Static linting | 0 | **OK** |
| `eslint-config-next` | `16.5.0` | https://www.npmjs.com/package/eslint-config-next | `MIT` | Dev | Next.js / React / core-web-vitals lint rules | 0 | **OK** |
| `prettier` | `3.10.2` | https://www.npmjs.com/package/prettier | `MIT` | Dev | Code formatter | 0 | **OK** |
| `vitest` | `4.1.12` | https://www.npmjs.com/package/vitest | `MIT` | Dev | Unit, component, CI & integration test runner | 0 | **OK** |
| `@vitest/coverage-v8` | `4.1.12` | https://www.npmjs.com/package/@vitest/coverage-v8 | `MIT` | Dev | V8 code coverage provider | 0 | **OK** |
| `@vitejs/plugin-react` | `5.2.0` | https://www.npmjs.com/package/@vitejs/plugin-react | `MIT` | Dev | React JSX transform for Vitest | 0 | **OK** |
| `@testing-library/react` | `16.3.3` | https://www.npmjs.com/package/@testing-library/react | `MIT` | Dev | React component testing helpers | 0 | **OK** |
| `jsdom` | `26.1.0` | https://www.npmjs.com/package/jsdom | `MIT` | Dev | DOM environment for component tests | 0 | **OK** |
| `fast-check` | `4.11.0` | https://www.npmjs.com/package/fast-check | `MIT` | Dev | Property-based testing support | 0 | **OK** |
| `@playwright/test` | `1.65.2` | https://www.npmjs.com/package/@playwright/test | `Apache-2.0` | Dev | Real-browser Chromium E2E test runner | 0 | **OK** |
| `@axe-core/playwright` | `4.10.2` | https://www.npmjs.com/package/@axe-core/playwright | **`MPL-2.0`** | Dev | Automated WCAG 2.2 AA accessibility scanner | 0 | **REVIEW (dev-only weak copyleft)** |
| `@types/node` | `20.19.43` | https://www.npmjs.com/package/@types/node | `MIT` | Dev | Node.js 20 TS types | 0 | **OK** |
| `@types/pg` | `8.23.1` | https://www.npmjs.com/package/@types/pg | `MIT` | Dev | `pg` TS types | 0 | **OK** |
| `@types/react` | `19.3.3` | https://www.npmjs.com/package/@types/react | `MIT` | Dev | React 19 TS types | 0 | **OK** |
| `@types/react-dom` | `19.3.0` | https://www.npmjs.com/package/@types/react-dom | `MIT` | Dev | ReactDOM 19 TS types | 0 | **OK** |

---

## 2. Transitive License Summary (`package-lock.json`)

| SPDX License Expression | Package Entries | Classification |
|---|---:|---|
| `MIT` | 487 | Permissive — **OK** |
| `Apache-2.0` | 47 | Permissive — **OK** |
| `ISC` | 22 | Permissive — **OK** |
| `BSD-2-Clause` | 9 | Permissive — **OK** |
| `BSD-3-Clause` | 6 | Permissive — **OK** |
| `BlueOak-1.0.0` | 2 | Permissive — **OK** |
| `MIT-0`, `CC0-1.0`, `0BSD`, `CC-BY-4.0` | 4 | Permissive / attribution — **OK** |
| `MPL-2.0` | 14 | Weak file-level copyleft — **REVIEW** (see below; all 14 are **dev-only**) |
| `LGPL-3.0-or-later` / dual with `Apache-2.0` | 14 | Optional transitive runtime image library — **REVIEW** (see below) |
| `GPL`, `AGPL`, `SSPL`, `BUSL`, `UNKNOWN` | **0** | **None present** |

### Weak-Copyleft `REVIEW` Items for Client Handover Notice (`LC-06`)
1. **`@axe-core/playwright@4.10.2` & `axe-core@4.10.3` (`MPL-2.0`, dev-only):** Used strictly in `tests/e2e/a11y-responsive.spec.ts`; never bundled into `.next` or deployed to runtime. Unmodified file-level MPL-2.0 imposes no copyleft obligation on application source.
2. **`lightningcss@1.33.0` + 11 platform prebuilds (`MPL-2.0`, dev-only):** Transitive CSS build dependency of Next.js/dev tooling; not distributed as modified source.
3. **`@img/sharp-libvips-*@1.3.5` (10 platform prebuilds, `LGPL-3.0-or-later`) & `@img/sharp-*@0.35.6` (4 prebuilds, `Apache-2.0 AND LGPL-3.0-or-later`):** Optional transitive binary dependency of `next` image optimization. ListingCheck uses zero `next/image` components; shared library is unmodified and dynamically linked. Client legal review should retain license notices if redistributing `node_modules` / container images (`LC-06`).

---

## 3. GitHub Actions & CI Supply-Chain Check

| Action | Pinned Commit SHA | Tag Comment | Verdict |
|---|---|---|---|
| `actions/checkout` | `d23441a48e516b6c34aea4fa41551a30e30af803` | `v6.1.0` | **OK** |
| `actions/setup-node` | `48b55a011bda9f5d6aeb4c2d9c7362e8dae4041e` | `v6.4.0` | **OK** |

- All workflow jobs run with explicit minimal `permissions`.
- `npm ci` uses committed `package-lock.json`.
- Zero `curl | sh` or unpinned remote script execution in repository workflows.
- `node_modules` installs zero known vulnerabilities; Prisma deliberately pinned at `6.12.0` (`GHSA-7589-6fvf-x4pw` avoided).
- **Overall Verdict:** **PASS WITH 3 STANDARD `REVIEW` NOTICES** (`0` blockers, `0` CVEs).
