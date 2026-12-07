import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import type { Pagination } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import type { CreateUserInput, UpdateUserInput } from "@/lib/validation/user";

type FieldIssue = { field: string; message: string };

const BCRYPT_ROUNDS = 12;

/** Colonnes renvoyées par l'API : passwordHash n'en sort jamais. */
const publicSelect = {
  id: true,
  username: true,
  email: true,
  fullName: true,
  role: true,
  isActive: true,
  teamId: true,
  team: { select: { name: true } },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type PublicUser = Prisma.UserGetPayload<{ select: typeof publicSelect }>;

/**
 * LIT-02 : crée un compte et sa trace d'audit dans la même transaction.
 * L'identifiant unique est garanti par l'index de la base (la validation l'a mis en minuscules) :
 * deux créations simultanées du même identifiant donnent un 201 et un 409.
 */
export async function createUser(input: CreateUserInput, actorId: string): Promise<PublicUser> {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  try {
    return await prisma.$transaction(async (tx) => {
      if (input.teamId) await assertTeamUsable(tx, input.teamId);

      const user = await tx.user.create({
        data: {
          username: input.username,
          email: input.email,
          fullName: input.fullName,
          passwordHash,
          role: input.role,
          teamId: input.teamId ?? null,
        },
        select: publicSelect,
      });

      await audit(tx, {
        userId: actorId,
        action: "USER_CREATE",
        entityType: "User",
        entityId: user.id,
        payload: { username: user.username, role: user.role, teamId: user.teamId },
      });

      return user;
    });
  } catch (error) {
    throw toConflict(error) ?? error;
  }
}

/**
 * LIT-02 : modifie, désactive ou réactive un compte.
 * Isolation sérialisable : deux administrateurs qui se désactivent l'un l'autre en même temps
 * ne peuvent pas laisser la plateforme sans administrateur actif.
 */
export async function updateUser(
  id: string,
  input: UpdateUserInput,
  actorId: string,
): Promise<PublicUser> {
  const passwordHash = input.password
    ? await bcrypt.hash(input.password, BCRYPT_ROUNDS)
    : undefined;

  try {
    return await prisma.$transaction(
      async (tx) => {
        const before = await tx.user.findUnique({
          where: { id },
          select: { role: true, isActive: true, email: true, fullName: true, teamId: true },
        });
        if (!before) throw new ApiError("NOT_FOUND", 404, "Compte introuvable.");
        if (id === actorId && input.isActive === false) {
          throw new ApiError(
            "SELF_DEACTIVATE",
            409,
            "Vous ne pouvez pas désactiver votre propre compte.",
          );
        }

        if (input.teamId) await assertTeamUsable(tx, input.teamId);

        const staysAdmin = (input.role ?? before.role) === "ADMIN";
        const staysActive = input.isActive ?? before.isActive;
        if (before.role === "ADMIN" && before.isActive && !(staysAdmin && staysActive)) {
          const otherAdmins = await tx.user.count({
            where: { role: "ADMIN", isActive: true, NOT: { id } },
          });
          if (otherAdmins === 0) {
            throw new ApiError(
              "LAST_ADMIN",
              409,
              "Il faut au moins un administrateur actif. Nommez-en un autre avant.",
            );
          }
        }

        const user = await tx.user.update({
          where: { id },
          data: {
            fullName: input.fullName,
            email: input.email,
            role: input.role,
            teamId: input.teamId,
            isActive: input.isActive,
            passwordHash,
            // Nouveau mot de passe ou réactivation : on repart sans verrouillage.
            ...(passwordHash || input.isActive === true
              ? { failedAttempts: 0, lockedUntil: null }
              : {}),
          },
          select: publicSelect,
        });

        await audit(tx, {
          userId: actorId,
          action: auditAction(before.isActive, user.isActive),
          entityType: "User",
          entityId: id,
          payload: {
            username: user.username,
            changes: changedFields(before, user),
            passwordChanged: Boolean(passwordHash),
          },
        });

        return user;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      throw new ApiError(
        "CONFLICT",
        409,
        "Ce compte vient d'être modifié par quelqu'un d'autre. Rechargez la page et recommencez.",
      );
    }
    throw toConflict(error) ?? error;
  }
}

function auditAction(wasActive: boolean, isActive: boolean) {
  if (wasActive && !isActive) return "USER_DEACTIVATE";
  if (!wasActive && isActive) return "USER_REACTIVATE";
  return "USER_UPDATE";
}

type Comparable = { role: string; isActive: boolean; email: string; fullName: string; teamId: string | null };

/** Champs réellement modifiés, avec avant/après. Jamais le mot de passe. */
function changedFields(before: Comparable, after: Comparable) {
  const fields = ["fullName", "email", "role", "teamId", "isActive"] as const;
  return Object.fromEntries(
    fields
      .filter((field) => before[field] !== after[field])
      .map((field) => [field, { from: before[field], to: after[field] }]),
  );
}

async function assertTeamUsable(tx: Prisma.TransactionClient, teamId: string) {
  const team = await tx.team.findUnique({ where: { id: teamId }, select: { isArchived: true } });
  if (!team || team.isArchived) {
    throw new ApiError("VALIDATION_ERROR", 422, "Données invalides.", [
      { field: "teamId", message: "Équipe introuvable ou archivée." },
    ]);
  }
}

/** Violation d'index unique → 409 sur le champ concerné. */
function toConflict(error: unknown): ApiError | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
    return null;
  }
  const target = error.meta?.target;
  const fields = Array.isArray(target) ? target.map(String) : [String(target ?? "")];
  const details: FieldIssue[] = [];
  if (fields.some((field) => field.includes("username"))) {
    details.push({ field: "username", message: "Cet identifiant est déjà pris." });
  }
  if (fields.some((field) => field.includes("email"))) {
    details.push({ field: "email", message: "Cette adresse email est déjà utilisée." });
  }
  return new ApiError("CONFLICT", 409, details[0]?.message ?? "Ce compte existe déjà.", details);
}

/** Liste des comptes, actifs d'abord, puis par nom. */
export async function listUsers({ skip, take }: Pagination) {
  const [items, total, active, admins] = await prisma.$transaction([
    prisma.user.findMany({
      orderBy: [{ isActive: "desc" }, { fullName: "asc" }, { id: "asc" }],
      skip,
      take,
      select: publicSelect,
    }),
    prisma.user.count(),
    prisma.user.count({ where: { isActive: true } }),
    prisma.user.count({ where: { isActive: true, role: "ADMIN" } }),
  ]);
  return { items, total, active, admins };
}

export async function getUser(id: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { id }, select: publicSelect });
  if (!user) throw new ApiError("NOT_FOUND", 404, "Compte introuvable.");
  return user;
}

/** Équipes proposées par le formulaire de compte. */
export function listActiveTeams() {
  return prisma.team.findMany({
    where: { isArchived: false },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

/**
 * Relu à chaque requête par la session (src/auth.ts) : un compte désactivé perd l'accès
 * tout de suite, et un nouveau rôle s'applique sans attendre l'expiration du jeton.
 */
export function getSessionAccount(id: string) {
  return prisma.user.findUnique({ where: { id }, select: { role: true, isActive: true } });
}
