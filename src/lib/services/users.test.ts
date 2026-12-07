import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authorizeCredentials } from "@/lib/credentials";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { createUserSchema, updateUserSchema } from "@/lib/validation/user";
import { createUser, getSessionAccount, updateUser } from "./users";

// Test d'intégration : PostgreSQL réel (docker compose en local, service postgres en CI).
// Chaque exécution crée ses propres lignes, préfixées, et les supprime à la fin.
const RUN = `u${Date.now().toString(36)}`;
const PASSWORD = "motdepasse123";

let actorId: string;
let teamId: string;
let archivedTeamId: string;

function input(overrides: Record<string, unknown> = {}) {
  return createUserSchema.parse({
    username: `${RUN}.membre`,
    email: `${RUN}.membre@test.local`,
    fullName: "Membre de test",
    password: PASSWORD,
    ...overrides,
  });
}

async function apiError(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

beforeAll(async () => {
  actorId = (
    await prisma.user.create({
      data: {
        username: `${RUN}.admin`,
        email: `${RUN}.admin@test.local`,
        passwordHash: "not-a-real-hash",
        fullName: "Admin de test",
        role: "ADMIN",
      },
    })
  ).id;
  teamId = (await prisma.team.create({ data: { name: `${RUN} Capteurs` } })).id;
  archivedTeamId = (
    await prisma.team.create({ data: { name: `${RUN} Ancienne`, isArchived: true } })
  ).id;
});

afterAll(async () => {
  // Les traces de connexion s'écrivent sans attendre (src/auth.ts) : leur laisser le temps d'arriver.
  await new Promise((resolve) => setTimeout(resolve, 300));
  const users = await prisma.user.findMany({
    where: { username: { startsWith: RUN } },
    select: { id: true },
  });
  const ids = users.map((user) => user.id);
  await prisma.auditLog.deleteMany({
    where: { OR: [{ userId: { in: ids } }, { entityId: { in: ids } }] },
  });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.team.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.$disconnect();
});

describe("createUser", () => {
  it("crée le compte avec son rôle, sans jamais renvoyer le mot de passe, et le journalise", async () => {
    const user = await createUser(input({ role: "TEAM_LEAD", teamId }), actorId);

    expect(user).toMatchObject({ role: "TEAM_LEAD", teamId, isActive: true });
    expect(user).not.toHaveProperty("passwordHash");

    const trace = await prisma.auditLog.findMany({
      where: { action: "USER_CREATE", entityId: user.id },
    });
    expect(trace).toHaveLength(1);
    expect(trace[0].userId).toBe(actorId);
    expect(JSON.stringify(trace[0].payload)).not.toContain(PASSWORD);

    // Le compte créé peut se connecter tout de suite.
    expect(await authorizeCredentials({ username: user.username, password: PASSWORD })).toMatchObject({
      id: user.id,
      role: "TEAM_LEAD",
    });
  });

  it("refuse un identifiant déjà pris, même saisi avec d'autres majuscules, sans rien journaliser", async () => {
    await createUser(input({ username: `${RUN}.pris`, email: `${RUN}.pris1@test.local` }), actorId);
    const before = await prisma.auditLog.count({ where: { userId: actorId } });

    const error = await apiError(
      createUser(
        input({ username: `${RUN}.PRIS`.toUpperCase(), email: `${RUN}.pris2@test.local` }),
        actorId,
      ),
    );

    expect(error.status).toBe(409);
    expect(error.details).toEqual([{ field: "username", message: "Cet identifiant est déjà pris." }]);
    expect(await prisma.auditLog.count({ where: { userId: actorId } })).toBe(before);
  });

  it("refuse une adresse email déjà utilisée", async () => {
    await createUser(input({ username: `${RUN}.mail1`, email: `${RUN}.mail@test.local` }), actorId);
    const error = await apiError(
      createUser(input({ username: `${RUN}.mail2`, email: `${RUN}.MAIL@test.local` }), actorId),
    );
    expect(error.status).toBe(409);
    expect(error.details).toEqual([
      { field: "email", message: "Cette adresse email est déjà utilisée." },
    ]);
  });

  it("deux créations simultanées du même identifiant : une seule passe", async () => {
    const username = `${RUN}.course`;
    const results = await Promise.allSettled([
      createUser(input({ username, email: `${RUN}.course1@test.local` }), actorId),
      createUser(input({ username, email: `${RUN}.course2@test.local` }), actorId),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect((rejected.reason as ApiError).status).toBe(409);
    expect(await prisma.user.count({ where: { username } })).toBe(1);
  });

  it("refuse une équipe archivée", async () => {
    const error = await apiError(
      createUser(
        input({ username: `${RUN}.arch`, email: `${RUN}.arch@test.local`, teamId: archivedTeamId }),
        actorId,
      ),
    );
    expect(error.status).toBe(422);
    expect(error.details).toEqual([{ field: "teamId", message: "Équipe introuvable ou archivée." }]);
  });
});

describe("updateUser", () => {
  it("un compte désactivé ne peut plus se connecter et perd sa session ; réactivé, il revient", async () => {
    const user = await createUser(
      input({ username: `${RUN}.depart`, email: `${RUN}.depart@test.local` }),
      actorId,
    );
    const credentials = { username: user.username, password: PASSWORD };
    expect(await authorizeCredentials(credentials)).not.toBeNull();

    const deactivated = await updateUser(user.id, updateUserSchema.parse({ isActive: false }), actorId);
    expect(deactivated.isActive).toBe(false);

    // Connexion refusée, et la session déjà ouverte est fermée à la requête suivante.
    expect(await authorizeCredentials(credentials)).toBeNull();
    expect(await getSessionAccount(user.id)).toEqual({ role: "MEMBER", isActive: false });
    expect(
      await prisma.auditLog.count({ where: { action: "USER_DEACTIVATE", entityId: user.id } }),
    ).toBe(1);

    await updateUser(user.id, updateUserSchema.parse({ isActive: true }), actorId);
    expect(await authorizeCredentials(credentials)).not.toBeNull();
    expect(
      await prisma.auditLog.count({ where: { action: "USER_REACTIVATE", entityId: user.id } }),
    ).toBe(1);
  });

  it("un nouveau rôle est vu par la session sans reconnexion, et journalisé avec avant/après", async () => {
    const user = await createUser(
      input({ username: `${RUN}.promu`, email: `${RUN}.promu@test.local` }),
      actorId,
    );

    await updateUser(user.id, updateUserSchema.parse({ role: "GUEST" }), actorId);

    expect((await getSessionAccount(user.id))?.role).toBe("GUEST");
    const trace = await prisma.auditLog.findFirstOrThrow({
      where: { action: "USER_UPDATE", entityId: user.id },
    });
    expect(trace.payload).toMatchObject({
      changes: { role: { from: "MEMBER", to: "GUEST" } },
      passwordChanged: false,
    });
  });

  it("un nouveau mot de passe remplace l'ancien", async () => {
    const user = await createUser(
      input({ username: `${RUN}.mdp`, email: `${RUN}.mdp@test.local` }),
      actorId,
    );
    await updateUser(user.id, updateUserSchema.parse({ password: "nouveaumdp456" }), actorId);

    expect(await authorizeCredentials({ username: user.username, password: PASSWORD })).toBeNull();
    expect(
      await authorizeCredentials({ username: user.username, password: "nouveaumdp456" }),
    ).not.toBeNull();
  });

  it("refuse qu'un administrateur désactive son propre compte", async () => {
    const error = await apiError(
      updateUser(actorId, updateUserSchema.parse({ isActive: false }), actorId),
    );
    expect(error.status).toBe(409);
    expect(error.code).toBe("SELF_DEACTIVATE");
  });

  it("404 sur un compte inexistant", async () => {
    const error = await apiError(
      updateUser("clx0000000000000000000000", updateUserSchema.parse({ isActive: false }), actorId),
    );
    expect(error.status).toBe(404);
  });
});
