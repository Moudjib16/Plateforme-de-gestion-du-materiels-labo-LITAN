import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import {
  createComponent,
  deleteComponent,
  getComponent,
  listComponents,
  recordMovement,
  updateComponent,
} from "./components";

/**
 * LIT-08 — « Une entrée ou une sortie crée un mouvement daté »,
 * « Une sortie supérieure au stock est refusée ».
 * LIT-09 — « Emprunter 3 unités sur 10 laisse 7 ; le retour remet 10 ».
 * Test d'intégration : PostgreSQL réel, pour que le décrément conditionnel soit vrai.
 */
const RUN = `c${Date.now().toString(36)}`;

let actorId: string;
let locationId: string;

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
      fullName: "Test LIT-08",
      passwordHash: "not-used",
      role: "ADMIN",
    },
  });
  actorId = actor.id;

  const location = await prisma.location.create({ data: { name: `${RUN}-Tiroir` } });
  locationId = location.id;
});

afterAll(async () => {
  await prisma.stockMovement.deleteMany({ where: { component: { name: { startsWith: RUN } } } });
  await prisma.auditLog.deleteMany({ where: { userId: actorId } });
  await prisma.component.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.location.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.user.deleteMany({ where: { username: { startsWith: RUN } } });
});

describe("création et stock initial", () => {
  it("une quantité initiale devient une entrée datée, pas un chiffre posé là", async () => {
    const component = await createComponent(
      { name: `${RUN}-Résistances`, type: "Passif", quantity: 8, minThreshold: 2, locationId },
      actorId,
    );

    expect(component.quantity).toBe(8);
    expect(component.location?.name).toBe(`${RUN}-Tiroir`);
    expect(component.isLowStock).toBe(false);

    const movements = await prisma.stockMovement.findMany({ where: { componentId: component.id } });
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({ type: "IN", reason: "RECEIPT", quantity: 8 });
    expect(movements[0]?.date).toBeInstanceOf(Date);

    const trace = await prisma.auditLog.findFirst({ where: { entityId: component.id, action: "COMPONENT_CREATE" } });
    expect(trace).not.toBeNull();
  });

  it("refuse un emplacement archivé, avec le champ fautif", async () => {
    const archived = await prisma.location.create({ data: { name: `${RUN}-Vieux`, isArchived: true } });
    const error = await apiError(
      createComponent({ name: `${RUN}-X`, type: "Passif", quantity: 1, minThreshold: 0, locationId: archived.id }, actorId),
    );
    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.details?.[0]?.field).toBe("locationId");
  });
});

describe("mouvements", () => {
  it("une sortie décrémente et laisse une trace datée", async () => {
    const component = await createComponent(
      { name: `${RUN}-LED`, type: "Actif", quantity: 10, minThreshold: 3, locationId },
      actorId,
    );

    const result = await recordMovement(component.id, { type: "OUT", quantity: 4, reason: "ADJUSTMENT" }, actorId);
    expect(result.component.quantity).toBe(6);
    expect(result.movement).toMatchObject({ type: "OUT", quantity: 4 });
    expect(result.component.isLowStock).toBe(false);

    const trace = await prisma.auditLog.findFirst({
      where: { entityId: component.id, action: "STOCK_MOVEMENT" },
      orderBy: { createdAt: "desc" },
    });
    expect(trace?.payload).toMatchObject({ stockBefore: 10, stockAfter: 6 });
  });

  it("refuse une sortie supérieure au stock, sans rien écrire", async () => {
    const component = await createComponent(
      { name: `${RUN}-Condensateurs`, type: "Passif", quantity: 5, minThreshold: 1, locationId },
      actorId,
    );

    const error = await apiError(recordMovement(component.id, { type: "OUT", quantity: 6, reason: "LOAN" }, actorId));
    expect(error.code).toBe("INSUFFICIENT_STOCK");
    expect(error.status).toBe(409);
    expect(error.details?.[0]?.field).toBe("quantity");

    const after = await getComponent(component.id);
    expect(after.quantity).toBe(5);
    expect(after.movements).toHaveLength(1);
  });

  it("une entrée incrémente, et repasse au-dessus du seuil", async () => {
    const component = await createComponent(
      { name: `${RUN}-Fils`, type: "Consommable", quantity: 2, minThreshold: 3, locationId },
      actorId,
    );
    expect((await getComponent(component.id)).isLowStock).toBe(true);

    const result = await recordMovement(component.id, { type: "IN", quantity: 5, reason: "RECEIPT" }, actorId);
    expect(result.component.quantity).toBe(7);
    expect(result.component.isLowStock).toBe(false);
  });

  it("404 sur un composant absent", async () => {
    const error = await apiError(recordMovement("ckabsent000000000000000000", { type: "IN", quantity: 1, reason: "RECEIPT" }, actorId));
    expect(error.code).toBe("NOT_FOUND");
  });
});

describe("LIT-09 — emprunt et retour d'un composant", () => {
  it("emprunter 3 unités sur 10 laisse 7 ; le retour remet 10", async () => {
    const component = await createComponent(
      { name: `${RUN}-Sondes`, type: "Consommable", quantity: 10, minThreshold: 2, locationId },
      actorId,
    );

    const borrowed = await recordMovement(component.id, { type: "OUT", quantity: 3, reason: "LOAN" }, actorId);
    expect(borrowed.component.quantity).toBe(7);

    const returned = await recordMovement(component.id, { type: "IN", quantity: 3, reason: "RETURN" }, actorId);
    expect(returned.component.quantity).toBe(10);

    const history = await getComponent(component.id);
    expect(history.movements.map((m) => [m.type, m.reason, m.quantity])).toEqual([
      ["IN", "RETURN", 3],
      ["OUT", "LOAN", 3],
      ["IN", "RECEIPT", 10],
    ]);

    const actions = await prisma.auditLog.findMany({
      where: { entityId: component.id, action: { in: ["COMPONENT_BORROW", "COMPONENT_RETURN"] } },
    });
    expect(actions.map((a) => a.action).sort()).toEqual(["COMPONENT_BORROW", "COMPONENT_RETURN"]);
  });

  it("un emprunt de plus que le stock est refusé, le stock reste à 7", async () => {
    const component = await createComponent(
      { name: `${RUN}-Pinces`, type: "Outillage", quantity: 10, minThreshold: 0, locationId },
      actorId,
    );
    await recordMovement(component.id, { type: "OUT", quantity: 3, reason: "LOAN" }, actorId);

    const error = await apiError(recordMovement(component.id, { type: "OUT", quantity: 8, reason: "LOAN" }, actorId));
    expect(error.code).toBe("INSUFFICIENT_STOCK");
    expect((await getComponent(component.id)).quantity).toBe(7);
  });
});

describe("LIT-15 — alerte de stock faible", () => {
  it("seuil 10, stock 11, sortie de 2 : l'alerte apparaît", async () => {
    const component = await createComponent(
      { name: `${RUN}-Alerte`, type: "Consommable", quantity: 11, minThreshold: 10, locationId },
      actorId,
    );
    expect(component.isLowStock).toBe(false);

    const after = await recordMovement(component.id, { type: "OUT", quantity: 2, reason: "LOAN" }, actorId);
    expect(after.component.quantity).toBe(9);
    expect(after.component.isLowStock).toBe(true);

    const rows = await listComponents();
    expect(rows.find((row) => row.id === component.id)?.isLowStock).toBe(true);

    const trace = await prisma.auditLog.findFirst({
      where: { entityId: component.id, action: "COMPONENT_BORROW" },
      orderBy: { createdAt: "desc" },
    });
    expect(trace?.payload).toMatchObject({ stockAfter: 9, lowStock: true });
  });

  it("le seuil se règle par composant : le même stock alerte ou non selon le seuil", async () => {
    const component = await createComponent(
      { name: `${RUN}-Seuil`, type: "Consommable", quantity: 5, minThreshold: 2, locationId },
      actorId,
    );
    expect((await getComponent(component.id)).isLowStock).toBe(false);

    const raised = await updateComponent(component.id, { minThreshold: 6 }, actorId);
    expect(raised.isLowStock).toBe(true);
    expect(raised.quantity).toBe(5);

    const lowered = await updateComponent(component.id, { minThreshold: 1 }, actorId);
    expect(lowered.isLowStock).toBe(false);

    const other = await createComponent(
      { name: `${RUN}-Seuil-Autre`, type: "Consommable", quantity: 5, minThreshold: 1, locationId },
      actorId,
    );
    // Le seuil de l'un ne touche pas l'autre : il est bien porté par le composant.
    expect((await updateComponent(component.id, { minThreshold: 10 }, actorId)).isLowStock).toBe(true);
    expect((await getComponent(other.id)).isLowStock).toBe(false);
  });
});

describe("modification et suppression", () => {
  it("modifie le nom et le seuil sans toucher au stock", async () => {
    const component = await createComponent(
      { name: `${RUN}-Multimètres`, type: "Mesure", quantity: 4, minThreshold: 1, locationId },
      actorId,
    );

    const updated = await updateComponent(component.id, { name: `${RUN}-Multimètres 2`, minThreshold: 5 }, actorId);
    expect(updated.name).toBe(`${RUN}-Multimètres 2`);
    expect(updated.quantity).toBe(4);
    expect(updated.isLowStock).toBe(true);
  });

  it("supprime un composant jamais mouvementé", async () => {
    const component = await createComponent(
      { name: `${RUN}-Vide`, type: "Divers", quantity: 0, minThreshold: 0, locationId },
      actorId,
    );
    await deleteComponent(component.id, actorId);
    await expect(getComponent(component.id)).rejects.toBeInstanceOf(ApiError);
  });

  it("refuse de supprimer un composant qui a un journal", async () => {
    const component = await createComponent(
      { name: `${RUN}-Oscillo`, type: "Mesure", quantity: 2, minThreshold: 0, locationId },
      actorId,
    );
    const error = await apiError(deleteComponent(component.id, actorId));
    expect(error.code).toBe("COMPONENT_IN_USE");
    expect(error.status).toBe(409);
    expect(await listComponents().then((rows) => rows.some((r) => r.id === component.id))).toBe(true);
  });
});
