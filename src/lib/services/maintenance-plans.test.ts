import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import {
  addMonthsUtc,
  completePlan,
  computeNextDue,
  createPlan,
  deactivatePlan,
  ensureDueTasks,
  listPlans,
} from "./maintenance-plans";

/**
 * LIT-23 — « Tous les N mois, une tâche de maintenance apparaît à l'échéance ».
 * Tests unitaires du calcul d'échéance + intégration PostgreSQL réelle.
 */
const RUN = `p${Date.now().toString(36)}`;

let actorId: string;
let categoryId: string;
let planEquipmentId: string;
let otherEquipmentId: string;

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
      username: `${RUN}-admin`,
      email: `${RUN}-admin@test.local`,
      fullName: "Admin LIT-23",
      passwordHash: "not-used",
      role: "ADMIN",
    },
  });
  actorId = actor.id;
  const category = await prisma.category.create({ data: { name: `${RUN}-Catégorie` } });
  categoryId = category.id;
  const planEquipment = await prisma.equipment.create({
    data: { reference: `${RUN}-PLAN`, designation: "Serveur préventif", categoryId },
  });
  planEquipmentId = planEquipment.id;
  const other = await prisma.equipment.create({
    data: { reference: `${RUN}-AUTRE`, designation: "Autre matériel", categoryId },
  });
  otherEquipmentId = other.id;
});

afterAll(async () => {
  const equipmentIds = [planEquipmentId, otherEquipmentId];
  const planIds = (
    await prisma.maintenancePlan.findMany({ where: { equipmentId: { in: equipmentIds } }, select: { id: true } })
  ).map((plan) => plan.id);
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { entityType: "MaintenancePlan", entityId: { in: planIds } },
        { entityType: "Equipment", entityId: { in: equipmentIds } },
      ],
    },
  });
  await prisma.intervention.deleteMany({ where: { equipmentId: { in: equipmentIds } } });
  await prisma.maintenancePlan.deleteMany({ where: { equipmentId: { in: equipmentIds } } });
  await prisma.equipment.deleteMany({ where: { id: { in: equipmentIds } } });
  await prisma.category.deleteMany({ where: { id: categoryId } });
  await prisma.user.deleteMany({ where: { id: actorId } });
  await prisma.$disconnect();
});

describe("LIT-23 — calcul des échéances", () => {
  it("ajoute N mois en UTC", () => {
    const due = computeNextDue(new Date("2026-12-24T00:00:00.000Z"), 6);
    expect(due.toISOString()).toBe("2027-06-24T00:00:00.000Z");
  });

  it("borne au dernier jour du mois cible", () => {
    expect(addMonthsUtc(new Date("2027-01-31T00:00:00.000Z"), 1).toISOString()).toBe(
      "2027-02-28T00:00:00.000Z",
    );
    expect(addMonthsUtc(new Date("2028-01-31T00:00:00.000Z"), 1).toISOString()).toBe(
      "2028-02-29T00:00:00.000Z",
    );
  });
});

describe("LIT-23 — plans et tâches à échéance", () => {
  it("crée un plan avec une échéance future et refuse les doublons actifs", async () => {
    const plan = await createPlan({ equipmentId: planEquipmentId, intervalMonths: 3 }, actorId);
    expect(plan.isActive).toBe(true);
    expect(plan.lastDoneAt).toBeNull();
    expect(plan.nextDueAt.getTime()).toBeGreaterThan(Date.now());

    const trace = await prisma.auditLog.findFirst({
      where: { entityType: "MaintenancePlan", entityId: plan.id, action: "MAINTENANCE_PLAN_CREATE" },
    });
    expect(trace).not.toBeNull();

    const error = await apiError(createPlan({ equipmentId: planEquipmentId, intervalMonths: 6 }, actorId));
    expect(error.status).toBe(409);
    expect(error.code).toBe("PLAN_EXISTS");
  });

  it("crée une seule tâche préventive ouverte quand le plan arrive à échéance", async () => {
    const plan = await prisma.maintenancePlan.findFirstOrThrow({
      where: { equipmentId: planEquipmentId, isActive: true },
    });
    await prisma.maintenancePlan.update({
      where: { id: plan.id },
      data: { nextDueAt: new Date(Date.now() - 60_000) },
    });

    const firstRun = await ensureDueTasks();
    const secondRun = await ensureDueTasks();
    expect(firstRun).toBeGreaterThanOrEqual(1);
    expect(secondRun).toBe(0);

    const tasks = await prisma.intervention.findMany({
      where: { equipmentId: planEquipmentId, type: "PREVENTIVE", status: "OPEN" },
    });
    expect(tasks).toHaveLength(1);

    const listed = await listPlans();
    const item = listed.find((entry) => entry.id === plan.id);
    expect(item?.due).toBe(true);
  });

  it("clôt la tâche ouverte, enregistre le compte rendu et décale l'échéance", async () => {
    const plan = await prisma.maintenancePlan.findFirstOrThrow({
      where: { equipmentId: planEquipmentId, isActive: true },
    });

    const updated = await completePlan(
      plan.id,
      { result: "Nettoyage et contrôle des disques.", technician: "Atelier", cost: 2500 },
      actorId,
    );

    expect(updated.lastDoneAt).not.toBeNull();
    expect(updated.nextDueAt.getTime()).toBeGreaterThan(Date.now());
    expect(updated.nextDueAt.getTime()).toBeGreaterThan(updated.lastDoneAt!.getTime());

    const openLeft = await prisma.intervention.count({
      where: { equipmentId: planEquipmentId, type: "PREVENTIVE", status: "OPEN" },
    });
    expect(openLeft).toBe(0);

    const closedTask = await prisma.intervention.findFirst({
      where: { equipmentId: planEquipmentId, type: "PREVENTIVE", status: "CLOSED" },
      orderBy: { closedAt: "desc" },
    });
    expect(closedTask?.result).toBe("Nettoyage et contrôle des disques.");
    expect(Number(closedTask?.cost)).toBe(2500);
  });

  it("désactive un plan", async () => {
    const plan = await prisma.maintenancePlan.findFirstOrThrow({
      where: { equipmentId: planEquipmentId, isActive: true },
    });
    const deactivated = await deactivatePlan(plan.id, actorId);
    expect(deactivated.isActive).toBe(false);

    const active = await prisma.maintenancePlan.count({
      where: { equipmentId: planEquipmentId, isActive: true },
    });
    expect(active).toBe(0);
  });
});
