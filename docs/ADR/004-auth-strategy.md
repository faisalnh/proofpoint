# 004 - Auth Strategy (NextAuth v5 + Prisma)

- Status: Accepted
- Date: 2024-12-16
- Context: We need role-aware authentication that fits the App Router and Prisma-backed user model without introducing a new IdP right now. NextAuth v5 (beta) is already selected; we want a minimal, secure-enough path for internal use that can evolve to SSO later.

## Decision

- Use **NextAuth v5** with the **Prisma Adapter** against our existing `User` model (string `id`, unique `email`, `role`).
- Default provider: **Email magic link** (`EmailProvider`) to avoid password handling and keep flows simple for internal users.
- Session strategy: **JWT** (default) to minimize DB round-trips; embed `user.id`, `email`, and `role` into the token/session for role checks.
- Environment variables required:
  - `NEXTAUTH_URL` (app origin) and `NEXTAUTH_SECRET` (random string).
  - `EMAIL_SERVER` (SMTP URI) and `EMAIL_FROM` (sender address).
- Store NextAuth tables in Prisma: `Account`, `Session`, `VerificationToken` (standard adapter schema).
- Provide a `auth.config.ts` and `src/app/api/auth/[...nextauth]/route.ts` using `NextAuth`, `PrismaAdapter`, and `EmailProvider`. Future SSO (OAuth/SAML) will require a new ADR.

## Consequences

- Email delivery must be configured per environment; without SMTP vars sign-in will fail. Local dev can use a test SMTP relay (e.g., mailhog) set in `.env.local`.
- JWT sessions need role claims added via callbacks; downstream middleware/routes will rely on these for authorization.
- Adding OAuth/SAML later will only require provider additions; if we pivot to an external IdP, we must draft another ADR and potentially adjust the adapter configuration.
- Because we avoid passwords, there is no password reset flow; auditing and access lifecycle should be managed via email ownership and future SSO integration.
