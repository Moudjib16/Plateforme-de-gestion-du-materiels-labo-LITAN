import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { NextResponse } from "next/server";
import type { Role } from "@prisma/client";
import { authorizeCredentials } from "@/lib/credentials";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { getSessionAccount } from "@/lib/services/users";

// Limites par IP : rafale sur l'API, et surtout tentatives de connexion.
const API_LIMIT = 120;
const API_WINDOW_MS = 60_000;
const LOGIN_LIMIT = 10;
const LOGIN_WINDOW_MS = 15 * 60_000;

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
      authorize: authorizeCredentials,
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
      // LIT-25 : le route handler valide lui-même le jeton du cron ou la session admin.
      if (pathname === "/api/notifications/overdue") {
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
    jwt: async ({ token, user }) => {
      const account = user as { id?: string; role?: Role } | undefined;
      if (account?.id) {
        token.uid = account.id;
        if (account.role) token.role = account.role;
        return token;
      }
      // LIT-02 : le compte est relu à chaque requête. Désactivé ou supprimé → session close
      // (null efface le cookie) ; rôle modifié → appliqué tout de suite.
      const uid = token.uid as string | undefined;
      if (!uid) return null;
      const current = await getSessionAccount(uid);
      if (!current?.isActive) return null;
      token.role = current.role;
      return token;
    },
    session: ({ session, token }) => {
      session.user.id = (token.uid as string | undefined) ?? "";
      session.user.role = (token.role as Role | undefined) ?? "GUEST";
      return session;
    },
  },
});
