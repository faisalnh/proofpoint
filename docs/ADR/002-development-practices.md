# 002 - Development Practices

- Status: Accepted
- Date: 2024-12-16
- Context: The team requires a disciplined workflow (ADR-first, TDD, Conventional Commits) to deliver an evidence-based appraisal system with high confidence in correctness and export fidelity.

## Decision

- **ADR-first:** Propose and record architectural decisions in `docs/ADR` before major changes; keep the index updated in `CLAUDE.md`.
- **TDD bias:** Write/adjust tests alongside features; prefer failing tests first for logic-heavy pieces (scoring, evidence rules, auth flows).
- **Conventional Commits:** Use `feat|fix|chore|docs|test` prefixes; keep commits scoped and reversible.
- **Linting/formatting/tests in CI:** Run lint and test scripts locally before pushing; keep Jest + RTL as the default harness.
- **Branching:** Use `main` as the trunk; feature branches for work; avoid rebasing shared work without coordination.
- **Docs & backlog:** Maintain sprint status in `CLAUDE.md`; document feature-level decisions and edge cases near implementation when helpful.

## Consequences

- Every significant change must be paired with an ADR entry/update and status in the CLAUDE index.
- Features without tests are exceptions that require explicit justification; edge cases (e.g., U-shaped evidence rules) must be codified in tests.
- Conventional commits enable clean changelog and release notes; avoid mixing unrelated changes in one commit.
- CI/CD (future) will gate merges on lint/test; local workflows must mirror that to reduce friction.
