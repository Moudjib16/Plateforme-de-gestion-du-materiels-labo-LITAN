import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { AUTH_POLICY } from "@/lib/auth-policy";

const MAX_ATTEMPTS = AUTH_POLICY.maxAttempts;
const LOCK_MINUTES = AUTH_POLICY.lockMinutes;

// Limites par IP : rafale sur l'API, et surtout tentatives de connexion.
const API_LIMIT = 120;
const API_WINDOW_MS = 60_000;
const LOGIN_LIMIT = 10;
const LOGIN_WINDOW_MS = 15 * 60_000;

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
          if (user && !locked) {
            const nowLocked = await registerFailure(user.id);
            auditLogin(nowLocked ? "LOGIN_LOCKED" : "LOGIN_FAILED", user.id, username);
          } else {
            auditLogin("LOGIN_FAILED", user?.id, username);
          }
          return null;
        }

        auditLogin("LOGIN", user.id, username);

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
      const ip = clientIp(request.headers);

      if (pathname.startsWith("/api/")) {
        const api = rateLimit(`api:${ip}`, API_LIMIT, API_WINDOW_MS);
        if (!api.ok) return tooManyRequests(api.retryAfter);
      }

      // Connexion (formulaire ou callback Auth.js) : 10 essais / 15 min / IP.
      const isLoginPost =
        request.method === "POST" &&
        (pathname === "/login" || pathname.startsWith("/api/auth/callback"));
      if (isLoginPost) {
        const attempt = rateLimit(`login:${ip}`, LOGIN_LIMIT, LOGIN_WINDOW_MS);
        if (!attempt.ok) return tooManyRequests(attempt.retryAfter);
      }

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
async function registerFailure(userId: string): Promise<boolean> {
  await prisma.user.updateMany({
    where: { id: userId },
    data: { failedAttempts: { increment: 1 } },
  });
  const locked = await prisma.user.updateMany({
    where: { id: userId, failedAttempts: { gte: MAX_ATTEMPTS } },
    data: { failedAttempts: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) },
  });
  return locked.count > 0;
}

// Journal LIT-21 : on n'écrit jamais le mot de passe, seulement l'identifiant tenté.
function auditLogin(action: string, userId: string | null | undefined, username: string) {
  void prisma.auditLog
    .create({
      data: {
        userId: userId ?? null,
        action,
        entityType: "User",
        entityId: userId ?? null,
        payload: { username },
      },
    })
    .catch(() => {});
}
