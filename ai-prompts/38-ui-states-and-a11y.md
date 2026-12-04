# 38 — UI states and accessibility · ListingCheck

**Stage:** Build
**Mode:** Plan then Agent  ·  **Fresh chat:** no
**Run after:** `20`–`23` (and `33`). All four screens exist: login, paste form, limit set, results, export.
**Attach / @-reference:** `docs/product/PRD.md` ("Non-functional baseline"), `docs/product/PILOT_SPEC.md` (§2 empty and error states), `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S4, §S12), `_state/PLAN.md`
**Anchor:** the F1 paste form and the F3 results table
**Gate:** none (wording on disclaimers follows LC-04, already closed before `23`)
**Human inputs needed:** a phone or a throttled browser profile to check the mobile layout
**Produces:** shared UI components and states, layout and landmarks, focus handling, live-region messages, styles. No new features.

## Role
You are a senior front-end engineer making every ListingCheck screen usable by keyboard, on a small phone and on a slow connection.

## Context
- UI must expose empty, loading and error states, keyboard-accessible controls and mobile-readable checklist screens (`PRD.md` "Non-functional baseline").
- Screens: login, listing list and paste form (title, five bullet slots, keywords, optional ASIN label), limit-set screen, results with field counts and keyword statuses, export screen and history.
- Each feature defines its own states in `PILOT_SPEC.md`: no listing shows paste fields only; no approved limit set shows a configuration blocker; no keywords shows a true empty result and a configuration action; no completed check shows a true empty export state; failures are retryable.
- Status is never colour-only: show "Within limit" / "Over limit by N" and "Present" / "Keyword not found" as text.
- Pasted text can be long. The form and table must stay responsive.
- The buyers are Indian agency operators. Assume mid-range Android and variable network (`02-STANDARDS.md §S4`).
- Cases touched: `LC-F1-F`, `LC-F2-F`, `LC-F3-F`, `LC-F4-F` (empty and error states).

## Task
1. Audit each screen for the four states (loading, empty, error, permission-denied) and fill the gaps with shared components. Messages say what happened and what to do next. Permission-denied sends anonymous users to login and shows a plain "not available" for other operators' resources without revealing existence.
2. Labels for every control. Five bullet inputs labelled "Bullet 1" to "Bullet 5". Field errors linked with `aria-describedby`. An error summary receives focus after a failed submit.
3. Live region announcements for: check complete, re-check required, review saved, export complete, export failed and retry available.
4. Keyboard pass: logical tab order, visible focus, no focus trap, no drag-only action, targets at least 24×24 CSS px.
5. Results table reflows at 320 px width and at 200% zoom without two-dimensional scrolling (stacked rows or labelled cells).
6. Respect `prefers-reduced-motion`. Contrast of 4.5:1 for body text and 3:1 for large text and controls.
7. Performance hygiene: no layout shift on state changes, no unnecessary client-side JavaScript on the login page, large paste does not freeze input.
8. Login form allows paste and password managers.

## Process
1. **Explore (read-only):** read all existing UI code and its tests. Note existing patterns.
2. **Plan:** reply with at most 6 bullets (components, states, screens, risks). Ask if an owner decision is open. Stop for approval.
3. **Tests first:** failing component or integration tests per state: empty paste form, configuration blocker, empty keywords, empty export, retryable error with live region text, labelled fields, error summary focus, text status labels. Show the right failures.
4. **Implement:** smallest change that passes. Reuse the F1 form conventions.
5. **Verify:** format, lint, typecheck, tests, audit. Run the accessibility tooling named in `56`. Fix until green.
6. **Self-review the diff:** list every file not in *Produces*.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: semantic HTML first, ARIA only when HTML cannot do it, shared components only after the second use.
- Standards for this stage: `§S4` (WCAG 2.2 AA items for keyboard, contrast, labels, reflow, targets, live regions), `§S12` (web vitals targets), `§S1` (render pasted text as text, never HTML).
- Do not build: new features, a design system, themes, dark-mode toggle unless already planned, charts, animations beyond reduced-motion-safe transitions, public marketing pages, an onboarding tour.
- No new dependency unless `_state/PLAN.md` names it. Accessibility testing libraries are dev dependencies and need verification.
- Never edit, skip, delete or loosen an existing test.
- Do not change protected files. Do not show listing text in page titles, URLs or error toasts.

## Acceptance (done means)
- [ ] Every screen has loading, empty, error and denied states, tested
- [ ] Every control has a programmatic label. Status is text, not colour only
- [ ] Keyboard-only walk-through of F1–F4 succeeds
- [ ] 320 px and 200% zoom show no two-dimensional scroll on results
- [ ] Format, lint, typecheck, tests and audit pass
- [ ] Standards checks pass: `§S4` items listed in Task
- [ ] Diff contains only this stage's work
- [ ] `_state/PROGRESS.md` updated

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not keep looping, weaken a test or widen scope.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands and results, (3) case IDs touched, (4) new dependencies (none unless approved), (5) assumptions, (6) open questions, (7) human review focus: focus management, live regions, wording of messages. Then propose a Conventional Commit message (`feat(ui): add shared states and accessibility fixes`) and PR description with the AI-assistance record.

## Stop and ask if
A fix would need a feature change, a screen's wording contradicts an owner-approved disclaimer, or a design choice needs a new UI dependency.
