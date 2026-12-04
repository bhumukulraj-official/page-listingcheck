# 56 — Accessibility and responsive checks · ListingCheck

**Stage:** Test
**Mode:** Agent  ·  **Fresh chat:** no
**Run after:** `38` and `52`. The app runs locally and on staging if `70` is done.
**Attach / @-reference:** `docs/product/PRD.md` ("Non-functional baseline"), `docs/engineering/TESTING_STRATEGY.md`, `ai-prompts/01-AGENT-RULES.md`, `02-STANDARDS.md` (§S4), `_state/PROGRESS.md`
**Anchor:** the e2e specs from `52-e2e-acceptance.md`
**Gate:** none
**Human inputs needed:** a human performs the manual keyboard and zoom pass or confirms the agent's recorded steps. Screen-reader use is optional and recorded if done.
**Produces:** automated accessibility checks wired into the e2e runner, a recorded evidence section in `docs/engineering/TEST_EVIDENCE.md` (if `55` has created it, append only) or a temporary note for `55`.

## Role
You are an accessibility engineer verifying that every ListingCheck screen meets the WCAG 2.2 AA items in the standards file.

## Context
- Key screens: login, listing list, paste form (title, five bullets, keywords, ASIN label), limit-set screen, results (field counts, keyword statuses), export screen and history, error and empty states.
- UI must be keyboard-accessible and mobile-readable (`PRD.md`).
- Statuses are text: "Within limit", "Over limit by N", "Present", "Keyword not found". Colour is not the only signal.
- Buyers are Indian agency operators on mid-range Android and slow networks.
- Pasted text may be long. Results must reflow at 320 px and 200% zoom.
- Case support: `LC-F1-F` … `LC-F4-F` (visible, understandable error states). This stage adds a UI evidence row, not a new case ID.

## Task
1. Add an automated axe-core run (through the e2e runner or the component test runner) on every key screen in each state: default, validation error, empty, configuration blocker, loading where visible, export failure. Fail the run on serious and critical violations. Record minor ones.
2. Keyboard-only pass: for J1 and J2 from `52`, complete the whole journey with the keyboard. Record each step, focus position after each action and any trap or invisible focus.
3. Responsive pass at 320 px width and at 200% zoom: no two-dimensional scroll on results and the paste form, no overlapped controls, no clipped labels.
4. Contrast check of text and controls with a tool. Record ratios for the main text, helper text, error text, disabled controls and focus indicator.
5. Check live regions: confirm that check complete, re-check required, review saved, export failed and retry available are announced (assert the live region text in tests).
6. Check `prefers-reduced-motion` handling.
7. Record the commands, tool versions, screens and results.

## Process
1. **Explore (read-only):** read the e2e setup, UI components and `38` output.
2. **Plan:** reply with at most 6 bullets (screens, tools, states, risks). Ask if a screen is missing. Stop for approval.
3. **Tests first:** add the axe checks and live-region tests. Run them and show current failures, not hide them.
4. **Implement:** do not fix UI here beyond test wiring. Record each failure and send fixes through `38` or `90-bugfix.md`.
5. **Verify:** format, lint, typecheck, run the new checks, audit.
6. **Self-review the diff:** only test wiring and evidence notes.

## Constraints
- Follow `01-AGENT-RULES.md`. Style recap: role-based selectors, one screen per test table row.
- Standards for this stage: `§S4` (keyboard, contrast, labels, errors, live regions, targets, reflow, reduced motion), `§S12` (layout shift).
- Do not build: a visual regression framework, new UI features, automated screen-reader scripts.
- Anti-cheating: do not disable axe rules to get green, do not exclude components from the scan, no `skip`/`only`, no deleted tests or reduced assertion counts. Any rule waiver needs a written reason and a human decision.
- No new dependency except the axe integration if `_state/PLAN.md` names it. Verify it.
- Never edit, skip, delete or loosen an existing test.
- Synthetic data only. Do not change protected files.

## Acceptance (done means)
- [ ] axe-core run on every key screen and state, zero serious or critical violations or each one listed as a defect
- [ ] Keyboard-only walk-through of J1 and J2 recorded with focus notes
- [ ] 320 px and 200% zoom checks recorded for results and paste form
- [ ] Contrast ratios recorded
- [ ] Live-region announcements asserted
- [ ] Format, lint, typecheck, tests and audit pass
- [ ] Diff contains only test wiring and evidence notes
- [ ] `_state/PROGRESS.md` updated. Evidence handed to `55`

## Failure budget
If the same check still fails after 3 focused attempts, or progress stalls, stop. Report what you tried, what you observed and your best hypothesis. Do not suppress rules or alter UI inside this stage.

## Output contract
Finish with a **verification report**: (1) files changed, (2) exact commands, tool versions and results, (3) screens and states checked, (4) new dependencies, (5) assumptions, (6) open questions, (7) human review focus: any waived rule, manual-pass notes. List defects. Propose a Conventional Commit message (`test(a11y): add axe checks and recorded manual pass`) and PR description with the AI-assistance record.

## Stop and ask if
A violation needs a design decision, a rule must be waived, or a real device is needed that is not available.
