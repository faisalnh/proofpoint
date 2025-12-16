# 001 - Architecture & Tech Stack

- Status: Accepted
- Date: 2024-12-16
- Context: We need a modern, full-stack web app for role-based performance appraisals with dynamic rubric-driven exports and evidence validation. The stack must support fast iteration, server-rendered UI, PDF-friendly layout, and a simple local persistence story.

## Decision

- Use **Next.js 16.0.10** with the **App Router** and **TypeScript** for server components, layouts, and server actions.
- Use **Tailwind CSS v3** with **DaisyUI** for UI components/themes to speed up consistent UI delivery and printable layouts.
- Use **SQLite** for local storage with **Prisma** as the ORM and migration tool.
- Use **NextAuth v5** for authentication with session support aligned to the Next 16 runtime.
- Use **Zod** for schema validation, especially for evidence and scoring rules.
- Use **Jest + React Testing Library** for unit/component tests and TDD.

## Consequences

- The UI foundation (Tailwind 3 + DaisyUI) must stay in sync to ensure component compatibility and printable styling.
- Prisma migrations will produce a file-based SQLite DB by default; future envs can swap providers via configuration.
- NextAuth v5 requires aligning auth flows with the App Router and server actions; we should plan ADRs for auth strategy and session handling.
- Testing will rely on next/jest for app-router compatibility; we should keep fixtures and mocks lean for server components.
- Any major architectural change (e.g., different DB, auth provider, or styling system) requires a new ADR before implementation.
