# 003 - Core Data Model (Hierarchy & Rubric Templates)

- Status: Accepted
- Date: 2024-12-16
- Context: We need a minimal, role-aware schema to support Staff → Manager → Director workflows and dynamic rubric-driven exports. Templates must be stored in a flexible format (JSON) to render grouped sections/indicators and to evolve without schema churn.

## Decision

- Introduce a `Role` enum with `STAFF`, `MANAGER`, `DIRECTOR`.
- Model `User` with `role`, `title`, `department`, and a self-relation for `manager`/`reports` to capture hierarchy.
- Store rubric definitions in a `RubricTemplate` table:
  - `role`: target role for the template.
  - `version`: integer for future revisions.
  - `sections` (Json): stores an ordered structure like:
    ```json
    [
      {
        "title": "I. COMPONENT TASK",
        "indicators": [
          { "code": "CT-1", "label": "Quality of deliverables", "weight": 0.3 },
          { "code": "CT-2", "label": "Timeliness", "weight": 0.2 }
        ]
      },
      {
        "title": "II. STRUCTURES",
        "indicators": [
          { "code": "ST-1", "label": "Process adherence", "weight": 0.25 }
        ]
      }
    ]
    ```
  - `isActive`: marks the live template per role.
  - `createdById`: optional author linkage.
- Keep the initial schema lean; add scoring/evidence tables later via dedicated ADRs.

## Consequences

- Dynamic export rendering will iterate `sections` JSON (grouped) instead of hardcoded rows.
- Versioned templates per role allow switching the active set without altering past data; persistence of historical scores will need a future ADR.
- Hierarchy is explicit via `managerId`; authorization and visibility rules can layer on top using this structure.
- Adding evidence/submission/score records will require new tables and ADRs, keeping this foundation stable.
