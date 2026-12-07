import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import {
  createReferential,
  deleteReferential,
  listReferentials,
  updateReferential,
} from "./referentials";

/**
 * LIT-06 — « Une catégorie utilisée par un matériel ne peut pas être supprimée ».
 * Test d'intégration : PostgreSQL réel. Le refus vient de la contrainte
 * `onDelete: Restrict` du schéma, traduite en 409 par le service.
 */
const RUN = `r${Date.now().toString(36)}`;

let actorId: string;
let usedCategoryId: string;
let freeCategoryId: string;
let equipmentId: string;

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
      fullName: "Test LIT-06",
      passwordHash: "not-used",
      role: "ADMIN",
    },
  });
  actorId = actor.id;

  const used = await createReferential("category", { name: `${RUN}-Utilisée` }, actorId);
  usedCategoryId = used.id;
  const free = await createReferential("category", { name: `${RUN}-Libre` }, actorId);
  freeCategoryId = free.id;

  const equipment = await prisma.equipment.create({
    data: {
      reference: `${RUN}-OSC-001`,
      designation: "Oscilloscope rattaché à la catégorie",
      categoryId: usedCategoryId,
    },
  });
  equipmentId = equipment.id;
});

afterAll(async () => {
  await prisma.auditLog.deleteMany({
    where: { entityId: { in: [usedCategoryId, freeCategoryId, equipmentId] } },
  });
  await prisma.equipment.deleteMany({ where: { id: equipmentId } });
  await prisma.category.deleteMany({ where: { id: { in: [usedCategoryId, freeCategoryId] } } });
  await prisma.user.deleteMany({ where: { username: `${RUN}-actor` } });
  await prisma.$disconnect();
});

describe("LIT-06 — suppression d'une catégorie", () => {
  it("refuse une catégorie utilisée par un matériel, et la laisse en place", async () => {
    const error = await apiError(deleteReferential("category", usedCategoryId, actorId));
    expect(error.status).toBe(409);
    expect(error.code).toBe("CATEGORY_IN_USE");

    const still = await prisma.category.findUnique({ where: { id: usedCategoryId } });
    expect(still).not.toBeNull();
  });

  it("supprime une catégorie que rien n'utilise", async () => {
    await deleteReferential("category", freeCategoryId, actorId);
    expect(await prisma.category.findUnique({ where: { id: freeCategoryId } })).toBeNull();
  });

  it("404 sur une catégorie inconnue", async () => {
    const error = await apiError(deleteReferential("category", "clx0000000000000000000000", actorId));
    expect(error.status).toBe(404);
  });
});

describe("LIT-06 — archivage et renommage", () => {
  it("archive sans perdre l'usage : la ligne sort des listes actives", async () => {
    const archived = await updateReferential("category", usedCategoryId, { isArchived: true }, actorId);
    expect(archived.isArchived).toBe(true);

    const rows = await listReferentials("category");
    const row = rows.find((item) => item.id === usedCategoryId);
    expect(row?.isArchived).toBe(true);
    expect(row?.usage).toBe(1);
  });

  it("refuse un nom déjà pris", async () => {
    const location = await createReferential("location", { name: `${RUN}-Salle` }, actorId);
    await createReferential("location", { name: `${RUN}-Salle 2` }, actorId);

    const error = await apiError(updateReferential("location", location.id, { name: `${RUN}-Salle 2` }, actorId));
    expect(error.status).toBe(409);
    expect(error.details?.[0]?.field).toBe("name");

    await prisma.auditLog.deleteMany({ where: { entityId: location.id } });
    await prisma.location.deleteMany({ where: { name: { startsWith: RUN } } });
  });

  it("renomme un fournisseur et garde son contact", async () => {
    const supplier = await createReferential(
      "supplier",
      { name: `${RUN}-Fournisseur`, contact: "contact@test.local" },
      actorId,
    );
    const renamed = await updateReferential("supplier", supplier.id, { name: `${RUN}-Fournisseur 2` }, actorId);
    expect(renamed.name).toBe(`${RUN}-Fournisseur 2`);
    expect(renamed.contact).toBe("contact@test.local");

    await prisma.auditLog.deleteMany({ where: { entityId: supplier.id } });
    await prisma.supplier.deleteMany({ where: { id: supplier.id } });
  });
});
