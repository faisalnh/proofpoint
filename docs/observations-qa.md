# Observation Workspace QA Checklist

## Automated regression

Configure a disposable PostgreSQL database:

```text
TEST_DATABASE_URL=postgresql://user:password@localhost:5432/proofpoint_test
```

It must differ from `DATABASE_URL`. The commands below force-reset it.

```bash
npm run test:observations
npm run test:observations:integration
npm run test:observations:performance
```

The integration suite covers:

- list/summary role scope, filters, pagination, and draft privacy
- manager department restrictions
- invalid staff/form combinations
- manager-created draft and assigned manager
- typed per-indicator answer saving
- submit, staff report visibility, and acknowledgement
- admin reassignment and reopening
- camelCase route response contracts

## Critical browser workflow

Run this workflow in a production build with separate manager, staff, and admin sessions:

```text
Manager creates draft
→ completes required answers
→ submits
→ staff views report
→ staff acknowledges
→ admin reassigns or reopens
```

Verify refresh and back/forward navigation at each stable URL. Verify the creation wizard warns before leaving after meaningful input and the editor clearly reports unsaved, saving, saved, and failed states.

## Accessibility audit

Test with keyboard only and at least one screen reader/browser combination.

- Every action, filter, combobox, tab, dialog, and form field is reachable in a logical order.
- Focus is trapped inside dialogs and returns to the trigger after close.
- Escape closes non-destructive dialogs; confirmation dialogs cannot be bypassed accidentally.
- Labels and accessible names identify staff, manager, dates, scores, notes, choices, search fields, and lifecycle actions.
- Validation errors are linked to their fields and announced.
- Autosave and save-failure changes are announced without moving focus.
- Required/optional state is available beyond color alone.
- Status badges and progress indicators have understandable text.
- Text and interactive controls meet WCAG AA contrast.
- At 200% zoom, content remains operable without horizontal page scrolling.
- With `prefers-reduced-motion: reduce`, navigation scrolling is not animated.

Recommended audits:

- Chrome/Edge Lighthouse accessibility audit on overview, list, creation, detail, and editor routes
- axe or equivalent automated scan
- VoiceOver + Safari on macOS/iOS
- NVDA + Firefox or Chrome on Windows when available

Automated audits complement but do not replace keyboard and screen-reader checks.

## Responsive audit

Test at minimum:

- 360 × 800 mobile
- 768 × 1024 tablet portrait
- 1024 × 768 tablet landscape
- 1440 × 900 desktop

Verify:

- global mobile navigation exposes Observation routes
- creation wizard steps, staff/form selection, dates, and review fit without clipping
- sticky mobile editor actions do not cover the focused field
- filter controls and pagination remain usable
- detail tabs and lifecycle cards wrap without overflow
- dialogs fit the viewport and remain scrollable
- touch targets are at least approximately 44 × 44 CSS pixels

## Realistic-volume performance

`npm run test:observations:performance` builds a disposable fixture with 1,000 observations and a 200-indicator rubric, then checks list, summary, and large-rubric detail query budgets and prints an `EXPLAIN (ANALYZE, BUFFERS)` plan.

Review the output for:

- list and summary latency within the documented budgets
- index scans for manager/status/update-time filtering
- bounded result sizes and pagination
- no sequential scan caused by an avoidable filter expression at realistic scale

Also test the editor in a production browser build with 100–200 indicators:

- typing remains responsive
- autosave does not create duplicate requests
- section navigation remains immediate
- memory usage stabilizes after repeated edits
- mobile sticky controls remain responsive

Performance budgets are guardrails for the disposable local environment, not production SLOs. Establish production SLOs from observed p95/p99 telemetry.
