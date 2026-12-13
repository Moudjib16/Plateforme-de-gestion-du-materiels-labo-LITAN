import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { createEquipmentSchema } from "@/lib/validation/equipment";
import { createEquipment, listCatalogue } from "./equipment";

// Test d'intégration : PostgreSQL réel (docker compose en local, service postgres en CI).
// Chaque exécution crée ses propres lignes, préfixées, et les supprime à la fin.
const RUN = `t${Date.now().toString(36)}`;

let actorId: string;
let inactiveUserId: string;
let categoryId: string;
let archivedCategoryId: string;

function input(overrides: Record<string, unknown> = {}) {
  return createEquipmentSchema.parse({
    designation: "Oscilloscope numérique 100 MHz",
    reference: `${RUN}-OSC-001`,
    categoryId,
    status: "AVAILABLE",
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
  const user = (username: string, isActive = true) =>
    prisma.user.create({
      data: {
        username,
        email: `${username}@test.local`,
        passwordHash: "not-a-real-hash",
        fullName: username,
        role: "ADMIN",
        isActive,
      },
    });
  actorId = (await user(`${RUN}-admin`)).id;
  inactiveUserId = (await user(`${RUN}-gone`, false)).id;
  categoryId = (await prisma.category.create({ data: { name: `${RUN} Oscilloscopes` } })).id;
  archivedCategoryId = (
    await prisma.category.create({ data: { name: `${RUN} Ancienne`, isArchived: true } })
  ).id;
});

afterAll(async () => {
  const userIds = [actorId, inactiveUserId].filter(Boolean);
  await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.equipment.deleteMany({ where: { reference: { startsWith: RUN.toUpperCase() } } });
  await prisma.category.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.$disconnect();
});

describe("createEquipment", () => {
  it("enregistre le matériel et sa trace d'audit", async () => {
    const equipment = await createEquipment(input(), actorId);

    expect(equipment.reference).toBe(`${RUN}-OSC-001`.toUpperCase());
    expect(equipment.status).toBe("AVAILABLE");

    const trace = await prisma.auditLog.findMany({
      where: { action: "EQUIPMENT_CREATE", entityId: equipment.id },
    });
    expect(trace).toHaveLength(1);
    expect(trace[0].userId).toBe(actorId);
  });

  it("le matériel enregistré apparaît aussitôt dans le catalogue", async () => {
    const equipment = await createEquipment(input({ reference: `${RUN}-CAT-001` }), actorId);
    const { items } = await listCatalogue({ page: 1, pageSize: 20, skip: 0, take: 20 });
    // Le catalogue est trié par date de création ; d'autres tests peuvent créer
    // une ligne plus récente dans la même base. On vérifie la présence, pas le rang.
    expect(items.some((item) => item.id === equipment.id)).toBe(true);
  });

  it("refuse une référence en double, même saisie en minuscules, sans rien journaliser", async () => {
    await createEquipment(input({ reference: `${RUN}-DUP-001` }), actorId);
    const before = await prisma.auditLog.count({ where: { userId: actorId } });

    const error = await apiError(
      createEquipment(input({ reference: `${RUN}-dup-001`, designation: "Autre" }), actorId),
    );

    expect(error.status).toBe(409);
    expect(error.details).toEqual([
      {
        field: "reference",
        message: "Cette référence existe déjà (Oscilloscope numérique 100 MHz).",
      },
    ]);
    expect(await prisma.auditLog.count({ where: { userId: actorId } })).toBe(before);
  });

  it("deux enregistrements simultanés de la même référence : un seul passe", async () => {
    const reference = `${RUN}-RACE-001`;
    const results = await Promise.allSettled([
      createEquipment(input({ reference }), actorId),
      createEquipment(input({ reference }), actorId),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect((rejected.reason as ApiError).status).toBe(409);
    expect(await prisma.equipment.count({ where: { reference: reference.toUpperCase() } })).toBe(1);
  });

  it("refuse une catégorie archivée", async () => {
    const reference = `${RUN}-ARC-001`;
    const error = await apiError(
      createEquipment(input({ reference, categoryId: archivedCategoryId }), actorId),
    );

    expect(error.status).toBe(422);
    expect(error.details).toEqual([
      { field: "categoryId", message: "Catégorie introuvable ou archivée." },
    ]);
    expect(await prisma.equipment.count({ where: { reference: reference.toUpperCase() } })).toBe(0);
  });

  it("refuse d'affecter le matériel à un compte désactivé", async () => {
    const error = await apiError(
      createEquipment(
        input({ reference: `${RUN}-AFF-001`, status: "ASSIGNED", currentUserId: inactiveUserId }),
        actorId,
      ),
    );

    expect(error.status).toBe(422);
    expect(error.details).toEqual([
      { field: "currentUserId", message: "Utilisateur introuvable ou désactivé." },
    ]);
  });

  it("enregistre un matériel affecté à son utilisateur actuel", async () => {
    const equipment = await createEquipment(
      input({ reference: `${RUN}-AFF-002`, status: "ASSIGNED", currentUserId: actorId }),
      actorId,
    );
    expect(equipment.status).toBe("ASSIGNED");
    expect(equipment.currentUserId).toBe(actorId);
  });
});
