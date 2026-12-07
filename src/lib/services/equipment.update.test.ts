import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { createEquipmentSchema, updateEquipmentSchema } from "@/lib/validation/equipment";
import {
  archiveEquipment,
  createEquipment,
  getEquipment,
  listCatalogue,
  restoreEquipment,
  updateEquipment,
} from "./equipment";

/**
 * LIT-05 — « Un matériel archivé disparaît du catalogue mais reste dans
 * l'historique ». Test d'intégration : PostgreSQL réel, lignes propres à
 * l'exécution, supprimées à la fin.
 */
const RUN = `u${Date.now().toString(36)}`;
const UNKNOWN_ID = "clx0000000000000000000000";

let actorId: string;
let categoryId: string;
let supplierId: string;
let locationId: string;
const equipmentIds: string[] = [];

function createInput(overrides: Record<string, unknown> = {}) {
  return createEquipmentSchema.parse({
    designation: "Oscilloscope LIT-05",
    reference: `${RUN}-OSC-${Math.random().toString(36).slice(2, 8)}`,
    categoryId,
    supplierId,
    locationId,
    status: "AVAILABLE",
    ...overrides,
  });
}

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

async function makeEquipment(overrides: Record<string, unknown> = {}) {
  const equipment = await createEquipment(createInput(overrides), actorId);
  equipmentIds.push(equipment.id);
  return equipment;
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
  categoryId = (await prisma.category.create({ data: { name: `${RUN} Catégorie` } })).id;
  supplierId = (await prisma.supplier.create({ data: { name: `${RUN} Fournisseur` } })).id;
  locationId = (await prisma.location.create({ data: { name: `${RUN} Emplacement` } })).id;
});

afterAll(async () => {
  await prisma.auditLog.deleteMany({ where: { userId: actorId } });
  await prisma.loan.deleteMany({ where: { equipmentId: { in: equipmentIds } } });
  await prisma.equipment.deleteMany({ where: { id: { in: equipmentIds } } });
  await prisma.supplier.deleteMany({ where: { id: supplierId } });
  await prisma.location.deleteMany({ where: { id: locationId } });
  await prisma.category.deleteMany({ where: { id: categoryId } });
  await prisma.user.deleteMany({ where: { id: actorId } });
  await prisma.$disconnect();
});

describe("LIT-05 — archivage", () => {
  it("sort le matériel du catalogue, le garde lisible et passe à ARCHIVED", async () => {
    const equipment = await makeEquipment({ reference: `${RUN}-ARCH-001` });

    const before = await listCatalogue({ page: 1, pageSize: 100, skip: 0, take: 100 });
    expect(before.items.some((item) => item.id === equipment.id)).toBe(true);

    const archived = await archiveEquipment(equipment.id, actorId);
    expect(archived.isArchived).toBe(true);
    expect(archived.status).toBe("ARCHIVED");

    const after = await listCatalogue({ page: 1, pageSize: 100, skip: 0, take: 100 });
    expect(after.items.some((item) => item.id === equipment.id)).toBe(false);

    const detail = await getEquipment(equipment.id);
    expect(detail.isArchived).toBe(true);
    expect(detail.status).toBe("ARCHIVED");
  });

  it("laisse une trace EQUIPMENT_ARCHIVE avec l'auteur", async () => {
    const equipment = await makeEquipment({ reference: `${RUN}-ARCH-002` });
    await archiveEquipment(equipment.id, actorId);

    const trace = await prisma.auditLog.findFirst({
      where: { entityId: equipment.id, action: "EQUIPMENT_ARCHIVE" },
    });
    expect(trace?.userId).toBe(actorId);
    expect(trace?.payload).toMatchObject({ previousStatus: "AVAILABLE" });
  });

  it("est idempotent : un second archivage n'ajoute pas de trace", async () => {
    const equipment = await makeEquipment({ reference: `${RUN}-ARCH-003` });
    await archiveEquipment(equipment.id, actorId);
    await archiveEquipment(equipment.id, actorId);

    const traces = await prisma.auditLog.count({
      where: { entityId: equipment.id, action: "EQUIPMENT_ARCHIVE" },
    });
    expect(traces).toBe(1);
  });

  it("refuse un matériel engagé dans un emprunt en attente ou validé", async () => {
    const equipment = await makeEquipment({ reference: `${RUN}-ARCH-LOAN` });
    await prisma.loan.create({
      data: {
        equipmentId: equipment.id,
        requesterId: actorId,
        startDate: new Date(),
        endDate: new Date(Date.now() + 86_400_000),
        status: "APPROVED",
      },
    });

    const error = await apiError(archiveEquipment(equipment.id, actorId));
    expect(error.status).toBe(409);
    expect(error.code).toBe("EQUIPMENT_ON_LOAN");
  });

  it("refuse un matériel à l'état LOANED, même sans ligne d'emprunt", async () => {
    const equipment = await prisma.equipment.create({
      data: {
        reference: `${RUN}-LOANED`,
        designation: "Matériel prêté",
        categoryId,
        status: "LOANED",
      },
    });
    equipmentIds.push(equipment.id);

    const error = await apiError(archiveEquipment(equipment.id, actorId));
    expect(error.status).toBe(409);
    expect(error.code).toBe("EQUIPMENT_ON_LOAN");
  });

  it("404 sur un identifiant inconnu", async () => {
    const error = await apiError(archiveEquipment(UNKNOWN_ID, actorId));
    expect(error.status).toBe(404);
  });
});

describe("LIT-05 — modification", () => {
  it("corrige la désignation et journalise les champs touchés", async () => {
    const equipment = await makeEquipment({ reference: `${RUN}-EDIT-001` });
    const updated = await updateEquipment(
      equipment.id,
      patch({ designation: "Oscilloscope de table", reference: `${RUN}-edit-001` }),
      actorId,
    );

    expect(updated.designation).toBe("Oscilloscope de table");
    expect(updated.reference).toBe(`${RUN}-EDIT-001`.toUpperCase());

    const trace = await prisma.auditLog.findFirst({
      where: { entityId: equipment.id, action: "EQUIPMENT_UPDATE" },
    });
    expect(trace?.userId).toBe(actorId);
  });

  it("refuse une référence déjà prise", async () => {
    const first = await makeEquipment({ reference: `${RUN}-DUP-001` });
    const second = await makeEquipment({ reference: `${RUN}-DUP-002` });

    const error = await apiError(updateEquipment(second.id, patch({ reference: first.reference }), actorId));
    expect(error.status).toBe(409);
    expect(error.details?.[0]?.field).toBe("reference");
  });

  it("refuse de modifier un matériel archivé", async () => {
    const equipment = await makeEquipment({ reference: `${RUN}-EDIT-ARCH` });
    await archiveEquipment(equipment.id, actorId);

    const error = await apiError(updateEquipment(equipment.id, patch({ designation: "X" }), actorId));
    expect(error.status).toBe(409);
  });

  it("exige un utilisateur pour ASSIGNED et interdit un utilisateur hors ASSIGNED", async () => {
    const equipment = await makeEquipment({ reference: `${RUN}-HOLDER-001` });

    const withoutHolder = await apiError(updateEquipment(equipment.id, patch({ status: "ASSIGNED" }), actorId));
    expect(withoutHolder.status).toBe(422);

    const withHolder = await apiError(updateEquipment(equipment.id, patch({ currentUserId: actorId }), actorId));
    expect(withHolder.status).toBe(422);

    const assigned = await updateEquipment(
      equipment.id,
      patch({ status: "ASSIGNED", currentUserId: actorId }),
      actorId,
    );
    expect(assigned.status).toBe("ASSIGNED");
    expect(assigned.currentUserId).toBe(actorId);
  });

  it("permet de désaffecter et d'effacer les champs facultatifs avec null", async () => {
    const equipment = await makeEquipment({
      reference: `${RUN}-CLEAR-001`,
      status: "ASSIGNED",
      currentUserId: actorId,
      notes: "note à effacer",
    });

    const updated = await updateEquipment(
      equipment.id,
      patch({
        status: "AVAILABLE",
        currentUserId: null,
        supplierId: null,
        locationId: null,
        notes: null,
      }),
      actorId,
    );

    expect(updated.status).toBe("AVAILABLE");
    expect(updated.currentUserId).toBeNull();
    expect(updated.supplierId).toBeNull();
    expect(updated.locationId).toBeNull();
    expect(updated.notes).toBeNull();
  });

  it("ne revérifie pas une catégorie archivée quand elle n'est pas modifiée", async () => {
    const equipment = await makeEquipment({ reference: `${RUN}-ARCH-REF` });
    await prisma.category.update({ where: { id: categoryId }, data: { isArchived: true } });
    try {
      const updated = await updateEquipment(
        equipment.id,
        patch({ notes: "note sans toucher la catégorie" }),
        actorId,
      );
      expect(updated.notes).toBe("note sans toucher la catégorie");
    } finally {
      await prisma.category.update({ where: { id: categoryId }, data: { isArchived: false } });
    }
  });

  it("refuse un changement de statut pendant un emprunt actif, mais autorise les notes", async () => {
    const equipment = await makeEquipment({ reference: `${RUN}-LOAN-EDIT` });
    await prisma.loan.create({
      data: {
        equipmentId: equipment.id,
        requesterId: actorId,
        startDate: new Date(),
        endDate: new Date(Date.now() + 86_400_000),
        status: "APPROVED",
      },
    });

    const error = await apiError(updateEquipment(equipment.id, patch({ status: "AVAILABLE" }), actorId));
    expect(error.status).toBe(409);
    expect(error.code).toBe("EQUIPMENT_ON_LOAN");

    const notes = await updateEquipment(equipment.id, patch({ notes: "notes autorisées" }), actorId);
    expect(notes.notes).toBe("notes autorisées");
  });

  it("journalise les anciennes et nouvelles valeurs", async () => {
    const equipment = await makeEquipment({ reference: `${RUN}-AUDIT-001` });
    await updateEquipment(equipment.id, patch({ designation: "Après" }), actorId);

    const trace = await prisma.auditLog.findFirst({
      where: { entityId: equipment.id, action: "EQUIPMENT_UPDATE" },
    });
    expect(trace?.payload).toMatchObject({
      before: { designation: "Oscilloscope LIT-05" },
      after: { designation: "Après" },
    });
  });

  it("permet de modifier les notes d'un matériel à l'état LOANED", async () => {
    const equipment = await prisma.equipment.create({
      data: {
        reference: `${RUN}-LOAN-NOTES`,
        designation: "Prêté",
        categoryId,
        status: "LOANED",
        currentUserId: actorId,
      },
    });
    equipmentIds.push(equipment.id);

    const updated = await updateEquipment(equipment.id, patch({ notes: "note sur un prêt" }), actorId);
    expect(updated.notes).toBe("note sur un prêt");
  });

  it("404 sur un identifiant inconnu", async () => {
    const error = await apiError(updateEquipment(UNKNOWN_ID, patch({ notes: "x" }), actorId));
    expect(error.status).toBe(404);
  });
});

describe("LIT-05 — restauration", () => {
  it("restaure l'état précédent (BROKEN) et journalise", async () => {
    const equipment = await makeEquipment({ reference: `${RUN}-REST-001`, status: "BROKEN" });
    await archiveEquipment(equipment.id, actorId);

    const restored = await restoreEquipment(equipment.id, actorId);
    expect(restored.isArchived).toBe(false);
    expect(restored.status).toBe("BROKEN");

    const trace = await prisma.auditLog.findFirst({
      where: { entityId: equipment.id, action: "EQUIPMENT_RESTORE" },
    });
    expect(trace?.userId).toBe(actorId);
  });

  it("est idempotent sur un matériel non archivé", async () => {
    const equipment = await makeEquipment({ reference: `${RUN}-REST-002` });
    await restoreEquipment(equipment.id, actorId);

    const traces = await prisma.auditLog.count({
      where: { entityId: equipment.id, action: "EQUIPMENT_RESTORE" },
    });
    expect(traces).toBe(0);
  });

  it("renvoie la fiche complète même si le matériel n'est pas archivé", async () => {
    const equipment = await makeEquipment({ reference: `${RUN}-REST-FULL` });
    const restored = await restoreEquipment(equipment.id, actorId);

    expect(restored.category.name).toBe(`${RUN} Catégorie`);
    expect(restored.supplier?.name).toBe(`${RUN} Fournisseur`);
  });

  it("404 sur un identifiant inconnu", async () => {
    const error = await apiError(restoreEquipment(UNKNOWN_ID, actorId));
    expect(error.status).toBe(404);
  });
});

describe("LIT-05 — lecture d'une fiche", () => {
  it("404 sur un identifiant inconnu", async () => {
    const error = await apiError(getEquipment(UNKNOWN_ID));
    expect(error.status).toBe(404);
  });
});
