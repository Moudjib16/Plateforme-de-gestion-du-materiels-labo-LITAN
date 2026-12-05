import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

// Hash jetable : compare même quand le compte n'existe pas, sinon la durée
// de réponse trahit les identifiants valides.
const DUMMY_HASH = bcrypt.hashSync("litan-timing-guard", 12);

const credentialsSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

// Sans AUTH_SECRET, Auth.js refuse de démarrer (MissingSecret). En dev on tolère
// un secret jetable pour que le login marche dès le premier `npm run dev`.
const secret =
  process.env.AUTH_SECRET ||
  (process.env.NODE_ENV === "production" ? undefined : "litan-dev-secret-not-for-production");

if (!process.env.AUTH_SECRET && process.env.NODE_ENV !== "production") {
  console.warn("[auth] AUTH_SECRET absent — secret de développement utilisé.");
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret,
  trustHost: true,
  // ~30 min d'inactivité : fenêtre réelle 25-35 min (maxAge + updateAge).
  session: { strategy: "jwt", maxAge: 30 * 60, updateAge: 5 * 60 },
  cookies: {
    sessionToken: {
      name: "litan.session",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: { username: {}, password: {} },
      authorize: async (raw) => {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { username, password } = parsed.data;

        const user = await prisma.user.findUnique({ where: { username } });
        const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
        const locked = Boolean(user?.lockedUntil && user.lockedUntil > new Date());
        if (!user || !user.isActive || !ok || locked) {
          // On ne prolonge pas un verrou déjà en cours.
          if (user && !locked) await registerFailure(user.id);
          return null;
        }

        if (user.failedAttempts > 0 || user.lockedUntil) {
          await prisma.user.update({
            where: { id: user.id },
            data: { failedAttempts: 0, lockedUntil: null },
          });
        }

        return { id: user.id, name: user.username, email: user.email, role: user.role };
      },
    }),
  ],
  callbacks: {
    authorized: async ({ auth: session, request }) => {
      const { pathname } = request.nextUrl;
      if (pathname === "/login" || pathname.startsWith("/api/auth") || pathname.startsWith("/api/health")) {
        return true;
      }
      if (pathname.startsWith("/api/")) {
        // L'API répond en JSON, pas en redirection HTML (docs/API-CONVENTIONS.md).
        return session
          ? true
          : NextResponse.json(
              { error: { code: "UNAUTHENTICATED", message: "Session expirée." } },
              { status: 401 },
            );
      }
      return Boolean(session);
    },
    jwt: ({ token, user }) => {
      const account = user as { id?: string; role?: Role } | undefined;
      if (account?.id) token.uid = account.id;
      if (account?.role) token.role = account.role;
      return token;
    },
    session: ({ session, token }) => {
      session.user.id = (token.uid as string | undefined) ?? "";
      session.user.role = (token.role as Role | undefined) ?? "GUEST";
      return session;
    },
  },
});

// Incrément atomique : deux tentatives simultanées ne repartent pas de 0.
async function registerFailure(userId: string) {
  await prisma.user.updateMany({
    where: { id: userId },
    data: { failedAttempts: { increment: 1 } },
  });
  await prisma.user.updateMany({
    where: { id: userId, failedAttempts: { gte: MAX_ATTEMPTS } },
    data: { failedAttempts: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) },
  });
}
