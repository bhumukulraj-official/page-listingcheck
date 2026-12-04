# 63 — Supply chain and licence audit · ListingCheck

**Stage:** Review
**Mode:** Agent (read-mostly)  ·  **Fresh chat:** no
**Run after:** `60`. Lockfile and CI exist. Run again after any dependency change.
**Attach / @-reference:** `package.json`, `package-lock.json`, `.github/workflows/` (or the CI folder), `docs/handover/HANDOVER.md` ("Source and access transfer procedure"), `docs/product/SCOPE.md`, `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S2, §S13), `_state/PLAN.md`
**Anchor:** none
**Gate:** LC-06 (IP and licence terms) for the allowed-licence policy. If open, use the default in `_state/SPEC-LOCK.md`.
**Human inputs needed:** the studio lead and client approve the allowed-licence policy. Counsel reviews any copyleft or unclear licence.
**Produces:** `_state/DEPENDENCY-AUDIT.md`. Dependency removals only if the plan and a human approve them.

## Role
You are a supply-chain reviewer verifying every dependency of ListingCheck before the code is handed to the client.

## Context
- Packages are installed from `package-lock.json` with `npm ci`. Versions are pinned. Look-ups are done live, not from memory (`02-STANDARDS.md §S2`).
- The client receives the source, lockfile and dependency notices (`HANDOVER.md`: "Source repository and license/IP terms", "Source and access transfer procedure"). IP and licence terms are an open commercial decision (LC-06).
- Likely categories: Next.js and React, PostgreSQL client or ORM, auth library, validation library, test runners, optional CSV or PDF library, accessibility test tool, property-testing library, load tool.
- The product has no Amazon SDK, no LLM SDK, no payment SDK. Any of these in the lockfile is a finding.
- CI actions must be pinned by full SHA with least-privilege permissions (`02-STANDARDS.md §S2`).

## Task
Write `_state/DEPENDENCY-AUDIT.md` with a table of every direct dependency and each notable transitive group: name, version, registry link, first-published date and age, weekly downloads, maintainer notes, licence (SPDX), runtime or dev, why it exists, audit result, verdict (`OK`, `REVIEW`, `BLOCKER`). Then check:
1. Every direct dependency is named in `_state/PLAN.md`. List extras.
2. Every package name exists on the official registry. Flag typos and lookalikes (slopsquatting).
3. Age under 30 days, single maintainer, recent maintainer change, deprecated status, install scripts (`postinstall`, `preinstall`, `prepare`).
4. `npm audit` result with severity counts. Each high or critical finding has a fix or a documented waiver.
5. Licences: list each. Flag copyleft (GPL, AGPL, LGPL), source-available and unknown licences. Note any that could block handover under the client's IP terms.
6. Lockfile integrity: the lockfile matches `package.json`, `npm ci` succeeds, no `git+` or tarball URLs, no registry other than the official one unless approved.
7. CI: actions pinned by full SHA, permissions least-privilege, no remote script execution.
8. Remove nothing yourself unless approved: list unused dependencies found by a read-only check.

## Process
1. **Explore (read-only):** read `package.json`, the lockfile and the CI files. Run `npm ci` in a clean checkout and `npm audit`.
2. **Plan:** reply with at most 6 bullets (counts of dependencies, risk areas, tools). Stop for approval.
3. **Tests first:** not applicable.
4. **Implement:** write the audit file. If an approved removal or version bump is needed, hand it to `93-dependency-update.md`.
5. **Verify:** the table covers every direct dependency in `package.json`.
6. **Self-review:** confirm only `_state/DEPENDENCY-AUDIT.md` changed.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: table first, short notes.
- Standards for this stage: `§S2` (package verification, known vulnerabilities, CI hygiene), `§S13` (dependency and licence list for handover).
- Do not build features. Do not add dependencies. Do not update versions here.
- Never edit tests, `docs/` or `internal-files/`. Do not change protected files (lockfile, workflows) in this stage.
- Do not execute install scripts from unknown packages outside a sandbox.
- Do not state legal conclusions. Mark licence concerns "for counsel review".

## Acceptance (done means)
- [ ] `_state/DEPENDENCY-AUDIT.md` covers every direct dependency with verdicts
- [ ] `npm audit` result recorded with severity counts and handling of each high or critical item
- [ ] Licence list complete. Any blocker licence called out
- [ ] CI pinning and permissions verified
- [ ] Diff contains only the audit file
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If a registry lookup or command still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Mark unverifiable items "unverified".

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs related (none), (4) new dependencies (none), (5) assumptions, (6) open questions, (7) human review focus: every `REVIEW` or `BLOCKER` row. Propose a Conventional Commit message (`docs: add dependency and licence audit`) and PR description with the AI-assistance record.

## Stop and ask if
A package is unknown to the registry, a licence blocks handover, a critical advisory has no fix, or a dependency was added outside the plan.
