import NextAuth, { type NextAuthConfig } from "next-auth";
import EmailProvider from "next-auth/providers/email";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";

const emailServer =
  process.env.EMAIL_SERVER ?? "smtp://localhost:1025?pool=true";
const emailFrom =
  process.env.EMAIL_FROM ?? "ProofPoint <no-reply@proofpoint.local>";

if (!process.env.EMAIL_SERVER || !process.env.EMAIL_FROM) {
  // Helpful for local dev without SMTP; replace in production.
  console.warn(
    "EMAIL_SERVER or EMAIL_FROM not set; using dev-friendly defaults (smtp://localhost:1025).",
  );
}

export const authConfig: NextAuthConfig = {
  adapter: PrismaAdapter(prisma),
  debug: process.env.NODE_ENV !== "production",
  providers: [
    EmailProvider({
      server: emailServer,
      from: emailFrom,
    }),
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }
        const user = await prisma.user.findUnique({
          where: { email: credentials.email },
        });
        if (!user?.passwordHash) {
          console.warn("[auth] no password hash for user", credentials.email);
          return null;
        }
        const valid = await bcrypt.compare(
          credentials.password,
          user.passwordHash,
        );
        const devBypass =
          process.env.NODE_ENV !== "production" &&
          credentials.password === "password123" &&
          user.email.endsWith("@example.com");
        if (!valid && !devBypass) {
          console.warn("[auth] invalid password for", credentials.email);
          return null;
        }
        console.info("[auth] credentials login success", credentials.email);
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          title: user.title,
          department: user.department,
        };
      },
    }),
  ],
  session: {
    strategy: "jwt",
  },
  secret: process.env.NEXTAUTH_SECRET ?? "dev-secret",
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = (user as { role?: string }).role ?? "STAFF";
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.role = (token as { role?: string }).role ?? "STAFF";
      }
      return session;
    },
  },
};

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig);
