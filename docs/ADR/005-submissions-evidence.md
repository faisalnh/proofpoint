# 005 - Submissions, Scores, and Evidence (U-Shaped Rule)

- Status: Accepted
- Date: 2024-12-16
- Context: We need a data model and validation approach to capture self-assessments, manager reviews, rubric-aligned scores, and evidence attachments. The "U-shaped" rule requires evidence for low (0–1) and high (3–4) scores.

## Decision

- Introduce submission + scoring tables:
  - `Submission`: links to owner (Staff), assigned manager/director, target `RubricTemplate`, and lifecycle status.
  - `Score`: per indicator, tied to a submission, with `kind` (`SELF` or `MANAGER`), score value, optional comment, and attached evidence.
  - `Evidence`: per score, storing description and optional URL.
- Enums:
  - `SubmissionStatus`: `DRAFT`, `SUBMITTED`, `MANAGER_REVIEW`, `DIRECTOR_ACK`, `FINALIZED`.
  - `ScoreKind`: `SELF`, `MANAGER`.
- Validation: Use Zod schemas to enforce the U-shaped rule—evidence required when `value` ≤ 1 or ≥ 3; optional at `value` = 2. Validation runs server-side before persisting scores/evidence.
- Seeding: Provide a default rubric template (sections + indicators with codes/weights) and sample users (Staff/Manager/Director) to enable demo flows and test exports.

## Consequences

- Submissions capture role routing (manager/director IDs) and status transitions; future workflow automation should update these states explicitly.
- Evidence is attached to scores for auditability and export; exports must show grouped sections with indicators and their evidence when required.
- Manager reviews can add `Score` rows with `kind = MANAGER`, enabling comparison against self-scores.
- Additional tables for approvals/history can be added later via new ADRs; this ADR focuses on the minimal MVP path for assessments and exports.
