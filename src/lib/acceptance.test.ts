import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Acceptation des deux stories encore ouvertes du Sprint 1, contre les route
 * handlers réels de la branche `rami-dev` et une vraie base :
 *
 *   LIT-05 — un matériel archivé disparaît du catalogue mais reste dans l'historique
 *   LIT-06 — une catégorie utilisée par un matériel ne peut pas être supprimée
 *
 * La session est simulée : seul le contrôle de permission est traversé, pas Auth.js.
 */
/**
 * Une variable DATABASE_URL renseignée ne prouve pas qu'une base écoute : la CI
 * de `rami-dev` la définit sans service PostgreSQL. On sonde réellement.
 */
const hasUrl = Boolean(process.env.DATABASE_URL);
const dbUp = hasUrl
  ? await prisma.$queryRaw`SELECT 1`.then(() => true).catch(() => false)
  : false;

const { session } = vi.hoisted(() => ({
  session: { user: { id: "unset", role: "ADMIN" as const, name: "test-admin" } },
}));

vi.mock("@/auth", () => ({ auth: async () => session }));

import { prisma } from "@/lib/prisma";
import { GET as listEquipment, POST as createEquipment } from "@/app/api/equipment/route";
import { DELETE as archiveEquipment } from "@/app/api/equipment/[id]/route";
import { POST as createCategory } from "@/app/api/categories/route";
import { DELETE as deleteCategory } from "@/app/api/categories/[id]/route";

const stamp = Date.now().toString(36).toUpperCase();
const reference = `AC-${stamp}`;
const usedCategory = `AC-CAT-${stamp}`;
const freeCategory = `AC-LIBRE-${stamp}`;

type Ctx = { params: Promise<{ id: string }> };
const ctx = (id: string): Ctx => ({ params: Promise.resolve({ id }) });

const post = (url: string, body: unknown) =>
  new Request(url, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

let equipmentId = "";
let usedCategoryId = "";
let freeCategoryId = "";

beforeAll(async () => {
  if (!dbUp) return;
  // Compte dédié : la CI n'a pas de seed, et le journal référence l'auteur.
  const admin = await prisma.user.upsert({
    where: { username: "test-acceptation" },
    update: {},
    create: {
      username: "test-acceptation",
      fullName: "Test d'acceptation",
      email: "test-acceptation@litan.local",
      passwordHash: "not-used-in-this-test",
      role: "ADMIN",
    },
  });
  session.user.id = admin.id;
});

afterAll(async () => {
  if (!dbUp) return;
  await prisma.auditLog.deleteMany({ where: { entityId: { in: [equipmentId, usedCategoryId, freeCategoryId] } } });
  if (equipmentId) await prisma.equipment.deleteMany({ where: { id: equipmentId } });
  await prisma.category.deleteMany({ where: { id: { in: [usedCategoryId, freeCategoryId].filter(Boolean) } } });
  await prisma.user.deleteMany({ where: { username: "test-acceptation" } });
  await prisma.$disconnect();
});

describe.skipIf(!dbUp)("LIT-06 — référentiels", () => {
  it("refuse de supprimer une catégorie utilisée par un matériel", async () => {
    const category = await createCategory(post("http://test/api/categories", { name: usedCategory }));
    expect(category.status).toBe(201);
    usedCategoryId = ((await category.json()) as { id: string }).id;

    const created = await createEquipment(
      post("http://test/api/equipment", {
        reference,
        designation: "Matériel de test d'acceptation",
        categoryId: usedCategoryId,
      }),
    );
    expect(created.status).toBe(201);
    equipmentId = ((await created.json()) as { id: string }).id;

    const refused = await deleteCategory(new Request("http://test", { method: "DELETE" }), ctx(usedCategoryId));
    expect(refused.status).toBe(409);
    const body = (await refused.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe("CATEGORY_IN_USE");

    const stillThere = await prisma.category.findUnique({ where: { id: usedCategoryId } });
    expect(stillThere).not.toBeNull();
  });

  it("supprime une catégorie que rien n'utilise", async () => {
    const category = await createCategory(post("http://test/api/categories", { name: freeCategory }));
    expect(category.status).toBe(201);
    freeCategoryId = ((await category.json()) as { id: string }).id;

    const removed = await deleteCategory(new Request("http://test", { method: "DELETE" }), ctx(freeCategoryId));
    expect(removed.status).toBe(204);
    expect(await prisma.category.findUnique({ where: { id: freeCategoryId } })).toBeNull();
  });
});

describe.skipIf(!dbUp)("LIT-05 — archivage d'un matériel", () => {
  it("sort le matériel du catalogue, le garde accessible et journalise l'archivage", async () => {
    const before = await listEquipment(new Request("http://test/api/equipment?search=" + reference));
    const beforeBody = (await before.json()) as { total: number; items: { id: string }[] };
    expect(beforeBody.total).toBe(1);
    expect(beforeBody.items[0]?.id).toBe(equipmentId);

    const archived = await archiveEquipment(new Request("http://test", { method: "DELETE" }), ctx(equipmentId));
    expect(archived.status).toBe(204);

    const after = await listEquipment(new Request("http://test/api/equipment?search=" + reference));
    const afterBody = (await after.json()) as { total: number };
    expect(afterBody.total).toBe(0);

    const row = await prisma.equipment.findUnique({ where: { id: equipmentId } });
    expect(row?.isArchived).toBe(true);
    expect(row?.status).toBe("ARCHIVED");

    const trace = await prisma.auditLog.findFirst({
      where: { entityId: equipmentId, action: "EQUIPMENT_ARCHIVE" },
    });
    expect(trace).not.toBeNull();
  });

  it("n'efface pas le matériel : la fiche reste consultable", async () => {
    const still = await prisma.equipment.findUnique({ where: { id: equipmentId } });
    expect(still).not.toBeNull();
    expect(still?.reference).toBe(reference);
  });
});
