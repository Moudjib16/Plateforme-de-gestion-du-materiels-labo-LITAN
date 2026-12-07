import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { createEquipmentSchema, updateEquipmentSchema } from "@/lib/validation/equipment";
import { archiveEquipment, getEquipment, listCatalogue, updateEquipment } from "./equipment";
import { createEquipment } from "./equipment";

/**
 * LIT-05 — « Un matériel archivé disparaît du catalogue mais reste dans l'historique ».
 * Test d'intégration : PostgreSQL réel, lignes propres à l'exécution, supprimées à la fin.
 */
const RUN = `a${Date.now().toString(36)}`;

let actorId: string;
let categoryId: string;
let equipmentId: string;

function patch(overrides: Record<string, unknown> = {}) {
  return updateEquipmentSchema.parse(overrides);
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
  const actor = await prisma.user.create({
    data: {
      username: `${RUN}-actor`,
      email: `${RUN}-actor@test.local`,
      fullName: "Test LIT-05",
      passwordHash: "not-used",
      role: "ADMIN",
    },
  });
  actorId = actor.id;

  const category = await prisma.category.create({ data: { name: `${RUN}-Catégorie` } });
  categoryId = category.id;

  const created = await createEquipment(
    createEquipmentSchema.parse({
      designation: "Oscilloscope à archiver",
      reference: `${RUN}-OSC-001`,
      categoryId,
      status: "AVAILABLE",
    }),
    actorId,
  );
  equipmentId = created.id;
});

afterAll(async () => {
  await prisma.auditLog.deleteMany({ where: { OR: [{ entityId: equipmentId }, { entityId: categoryId }] } });
  await prisma.equipment.deleteMany({ where: { id: equipmentId } });
  await prisma.category.deleteMany({ where: { id: categoryId } });
  await prisma.user.deleteMany({ where: { username: `${RUN}-actor` } });
  await prisma.$disconnect();
});

describe("LIT-05 — archivage", () => {
  it("sort le matériel du catalogue", async () => {
    const before = await listCatalogue({ skip: 0, take: 100, page: 1, pageSize: 100 });
    expect(before.items.some((item) => item.id === equipmentId)).toBe(true);

    await archiveEquipment(equipmentId, actorId);

    const after = await listCatalogue({ skip: 0, take: 100, page: 1, pageSize: 100 });
    expect(after.items.some((item) => item.id === equipmentId)).toBe(false);
  });

  it("garde la fiche lisible et passe l'état à « Archivé »", async () => {
    const equipment = await getEquipment(equipmentId);
    expect(equipment.isArchived).toBe(true);
    expect(equipment.status).toBe("ARCHIVED");
    expect(equipment.reference).toBe(`${RUN}-OSC-001`.toUpperCase());
  });

  it("laisse une trace dans le journal", async () => {
    const trace = await prisma.auditLog.findFirst({
      where: { entityId: equipmentId, action: "EQUIPMENT_ARCHIVE" },
    });
    expect(trace).not.toBeNull();
    expect(trace?.userId).toBe(actorId);
  });

  it("est idempotent : un second archivage n'ajoute pas de trace", async () => {
    await archiveEquipment(equipmentId, actorId);
    const traces = await prisma.auditLog.count({
      where: { entityId: equipmentId, action: "EQUIPMENT_ARCHIVE" },
    });
    expect(traces).toBe(1);
  });

  it("refuse de modifier un matériel archivé sans l'avoir restauré", async () => {
    const error = await apiError(updateEquipment(equipmentId, patch({ designation: "Renommé" }), actorId));
    expect(error.status).toBe(409);
  });
});

describe("LIT-05 — modification", () => {
  let editableId: string;

  beforeAll(async () => {
    const created = await createEquipment(
      createEquipmentSchema.parse({
        designation: "Multimètre à corriger",
        reference: `${RUN}-MUL-001`,
        categoryId,
        status: "AVAILABLE",
      }),
      actorId,
    );
    editableId = created.id;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { entityId: editableId } });
    await prisma.equipment.deleteMany({ where: { id: editableId } });
  });

  it("corrige la désignation et journalise les champs touchés", async () => {
    const updated = await updateEquipment(editableId, patch({ designation: "Multimètre de table" }), actorId);
    expect(updated.designation).toBe("Multimètre de table");

    const trace = await prisma.auditLog.findFirst({
      where: { entityId: editableId, action: "EQUIPMENT_UPDATE" },
    });
    expect(trace).not.toBeNull();
  });

  it("refuse une référence déjà prise", async () => {
    const error = await apiError(
      updateEquipment(editableId, patch({ reference: `${RUN}-OSC-001` }), actorId),
    );
    expect(error.status).toBe(409);
    expect(error.details?.[0]?.field).toBe("reference");
  });

  it("refuse un état « Affecté » sans utilisateur, et un utilisateur sans état « Affecté »", async () => {
    const withoutHolder = await apiError(updateEquipment(editableId, patch({ status: "ASSIGNED" }), actorId));
    expect(withoutHolder.status).toBe(422);

    const withHolder = await apiError(
      updateEquipment(editableId, patch({ currentUserId: actorId }), actorId),
    );
    expect(withHolder.status).toBe(422);
  });

  it("404 sur un identifiant inconnu", async () => {
    const error = await apiError(updateEquipment("clx0000000000000000000000", patch({ notes: "x" }), actorId));
    expect(error.status).toBe(404);
  });
});
