1. Project Overview
Project Name: ProofPoint Description: A role-based Performance Appraisal System designed to reduce subjectivity through evidence-based grading. Key Features:

Hierarchy: Staff > Manager > Director.

Evidence Rule: "U-Shaped" validation (Evidence mandatory for Low [0-1] and High [3-4] scores).

Export: Professional PDF/Printable output based on dynamic rubrics.

2. Technology Stack (Strict)
Framework: Next.js 16 (App Router, Server Actions).

Language: TypeScript.

Styling: Tailwind CSS + DaisyUI (Must use DaisyUI components for consistent UI).

Database: SQLite (file-based).

ORM: Prisma.

Auth: NextAuth.js (v5).

Validation: Zod (Server-side validation for evidence rules).

Testing: Jest / React Testing Library (TDD approach).

3. Development Methodology & Rules
Documentation First (ADR System)
Location: All architectural decisions must be recorded in docs/ADR.

Format: Numbered files (e.g., 001-init.md, 002-auth-strategy.md).

Index: Keep a running index of approved ADRs in the Project Status section below.

Trigger: If a user asks for a major change, propose an ADR first.

Workflow Protocol
Start of Project: Discuss/Research -> Write Objectives in CLAUDE.md.

Start of Sprint: "Proceed with Sprint ###".

Code Changes: Follow TDD (Test Driven Development) where appropriate.

Commits: Use Conventional Commits (e.g., feat: add rubric table, fix: score calculation).

End of Sprint: "Wrap up sprint. Bump version, commit, tag and push".

Interaction Incantations
The user will trigger specific actions using these phrases. The Agent must adhere to them:

"Add an ADR re: [Topic]" -> Create the MD file and update the Index.

"Make an initial project plan" -> Generate the Sprint Backlog in this file.

"What's next?" -> Check the Current Sprint section below and suggest the next task.

4. Specific Requirement: Appraisal Export (Dynamic Report)
Critical Requirement: The system must generate a final appraisal document (View/PDF) that follows a formal tabular layout similar to the provided Excel reference, but with Dynamic Content.

Layout Structure:

Header:

Employee Name, Department.

Supervisor Name (Atasan Langsung) & Supervisor Title (Jabatan).

Assessment Period (e.g., "Semester 1 2024-2025").

Dynamic Table Content (Must Iterate Database Data):

The rows must not be hardcoded. They must be fetched from the RubricTemplate assigned to the user's role (e.g., SMS, IT Support, CRM, Web Dev).

Columns: No (Number), Unsur Penilaian (Section/Indicator Name), Skor Individu (Score).

Grouping: Indicators must be grouped under their Section Headers (e.g., "I. COMPONENT TASK", "II. STRUCTURES").

Footer (Digital Acknowledgement):

No physical signature lines. Use a digital status block.

Format:

"Dinilai oleh: [Name of Manager], [Jabatan]" (Assessed by).

"Diketahui oleh: [Name of Director]" (Acknowledged by).

"Disepakati oleh: [Name of Staff]" (Agreed by).

Nilai Prestasi: A summary box showing the Final Weighted Score (Number) and Grade (Letter).

5. Project Status & Indices
ADR Index
001 - Architecture & Tech Stack
002 - Development Practices
003 - Core Data Model (Hierarchy & Rubric Templates)
004 - Auth Strategy (NextAuth v5 + Prisma)
005 - Submissions, Scores, and Evidence (U-Shaped Rule)

Sprint Backlog
Sprint 0: Initialization & Setup

[x] Initialize Next.js 16 + DaisyUI project.

[x] Set up Prisma + SQLite schema.

[x] Create ADR 001: Architecture & Tech Stack.

[x] Create ADR 002: Development Best Practices (TDD, Conventional Commits).

Sprint 1: Core Database & Auth

[x] Implement Users & Hierarchy (Staff/Mgr/Director).

[x] Implement Dynamic Rubric Template Schema (JSON storage for Sections/Indicators).

[x] Set up NextAuth v5.

Sprint 2: The Assessment Logic

[ ] Create "U-Shaped" Evidence Validation Logic (Zod).

[ ] Build Staff Self-Assessment Form.

[ ] Build Manager Review Form (Split View).

Sprint 3: Export & Finalization

[ ] Build the "Dynamic Report View" (DaisyUI Table) matching the export requirements.

[ ] Implement the Digital Acknowledgement/Approval workflow (Director).

Current Version
v0.0.0 (Pre-alpha)
