import bcrypt from "bcryptjs";
import { z } from "zod";
import { AUTH_POLICY } from "@/lib/auth-policy";
import { prisma } from "@/lib/prisma";

// Sorti de src/auth.ts (LIT-02) pour être testé sans charger Auth.js.

const MAX_ATTEMPTS = AUTH_POLICY.maxAttempts;
const LOCK_MINUTES = AUTH_POLICY.lockMinutes;

// Hash jetable : compare même quand le compte n'existe pas, sinon la durée
// de réponse trahit les identifiants valides.
const DUMMY_HASH = bcrypt.hashSync("litan-timing-guard", 12);

// Identifiants enregistrés en minuscules (LIT-02, src/lib/validation/user.ts).
const credentialsSchema = z.object({
  username: z.string().trim().min(1).toLowerCase(),
  password: z.string().min(1),
});

/** Connexion (LIT-01) : identifiant et mot de passe. Appelée par le provider Credentials de src/auth.ts. */
export async function authorizeCredentials(raw: unknown) {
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
}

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
