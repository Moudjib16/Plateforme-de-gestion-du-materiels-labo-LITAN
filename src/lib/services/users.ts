import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import type { Pagination } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import type { CreateUserInput, UpdateUserInput } from "@/lib/validation/user";

/** Identifiant de connexion : espaces de bord retirés, casse repliée. */
export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

/** Colonnes publiques : passwordHash n'y figure jamais. */
const publicSelect = {
  id: true,
  username: true,
  email: true,
  fullName: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type PublicUser = Prisma.UserGetPayload<{ select: typeof publicSelect }>;

export async function listUsers(pagination: Pagination, search?: string) {
  const term = search?.trim();
  const where: Prisma.UserWhereInput = term
    ? {
        OR: [
          { username: { contains: term, mode: "insensitive" } },
          { fullName: { contains: term, mode: "insensitive" } },
        ],
      }
    : {};

  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: publicSelect,
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.user.count({ where }),
  ]);

  return { items, total };
}

export async function getUser(id: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { id }, select: publicSelect });
  if (!user) throw new ApiError("NOT_FOUND", 404, "Compte introuvable.");
  return user;
}

export async function createUser(input: CreateUserInput, actorId: string): Promise<PublicUser> {
  const username = normalizeUsername(input.username);
  const email = input.email.trim();
  const passwordHash = await bcrypt.hash(input.password, 12);

  return withUniqueGuard(() =>
    prisma.$transaction(async (tx) => {
      await assertUsernameAvailable(tx, username);
      await assertEmailAvailable(tx, email);

      const user = await tx.user.create({
        data: { username, email, fullName: input.fullName, passwordHash, role: input.role },
        select: publicSelect,
      });

      await audit(tx, {
        userId: actorId,
        action: "CREATE",
        entityType: "User",
        entityId: user.id,
        payload: { username: user.username, role: user.role },
      });

      return user;
    }),
  );
}

export async function updateUser(
  id: string,
  input: UpdateUserInput,
  actorId: string,
): Promise<PublicUser> {
  const passwordHash = input.password ? await bcrypt.hash(input.password, 12) : undefined;
  const email = input.email?.trim();

  return withUniqueGuard(() =>
    prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { id }, select: { id: true } });
      if (!existing) throw new ApiError("NOT_FOUND", 404, "Compte introuvable.");
      if (email) await assertEmailAvailable(tx, email, id);

      const user = await tx.user.update({
        where: { id },
        data: {
          ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
          ...(email !== undefined ? { email } : {}),
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(passwordHash ? { passwordHash } : {}),
        },
        select: publicSelect,
      });

      await audit(tx, {
        userId: actorId,
        action: "UPDATE",
        entityType: "User",
        entityId: id,
        payload: {
          changes: Object.keys(input).filter((key) => key !== "password"),
          passwordChanged: Boolean(input.password),
        },
      });

      return user;
    }),
  );
}

async function assertUsernameAvailable(tx: Prisma.TransactionClient, username: string) {
  const taken = await tx.user.findFirst({
    where: { username: { equals: username, mode: "insensitive" } },
    select: { id: true },
  });
  if (taken) throw new ApiError("USERNAME_TAKEN", 409, "Ce nom d'utilisateur est déjà pris.");
}

async function assertEmailAvailable(
  tx: Prisma.TransactionClient,
  email: string,
  exceptId?: string,
) {
  const taken = await tx.user.findFirst({
    where: {
      email: { equals: email, mode: "insensitive" },
      ...(exceptId ? { NOT: { id: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (taken) throw new ApiError("EMAIL_TAKEN", 409, "Cette adresse email est déjà utilisée.");
}

/** Filet de sécurité face à une course entre deux créations (contrainte unique PostgreSQL). */
async function withUniqueGuard<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError("CONFLICT", 409, "Identifiant ou email déjà utilisé.");
    }
    throw error;
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}
