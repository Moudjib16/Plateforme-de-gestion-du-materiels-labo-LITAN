import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import {
  createMaintenancePlanSchema,
  updateMaintenancePlanSchema,
} from "@/lib/validation/maintenance-plan";
import { closeIntervention, recordIntervention } from "./maintenance-admin";
import {
  addMonthsUtc,
  createMaintenancePlan,
  ensureDuePreventiveInterventions,
  listMaintenancePlans,
  setMaintenancePlanActive,
  startOfUtcDay,
} from "./maintenance-plans";

/**
 * LIT-23 — « Tous les N mois, une tâche de maintenance apparaît à l'échéance. »
 * Tests d'intégration sur PostgreSQL réel.
 */
const RUN = `p${Date.now().toString(36)}`;
const DAY_MS = 24 * 60 * 60 * 1000;

let actorId: string;
let categoryId: string;
let sequence = 0;
const equipmentIds: string[] = [];

function dayInput(value: Date) {
  return value.toISOString().slice(0, 10);
}

function daysAgo(days: number) {
  return startOfUtcDay(new Date(Date.now() - days * DAY_MS));
}

async function apiError(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

async function makeEquipment(suffix: string, archived = false) {
  sequence += 1;
  const equipment = await prisma.equipment.create({
    data: {
      reference: `${RUN}-${suffix}-${sequence}`,
      designation: `Matériel préventif ${suffix}`,
      categoryId,
      status: archived ? "ARCHIVED" : "AVAILABLE",
      isArchived: archived,
    },
  });
  equipmentIds.push(equipment.id);
  return equipment;
}

async function cleanupEquipment() {
  for (const equipmentId of equipmentIds.splice(0)) {
    await prisma.auditLog.deleteMany({ where: { entityType: "Equipment", entityId: equipmentId } });
    await prisma.intervention.deleteMany({ where: { equipmentId } });
    await prisma.maintenancePlan.deleteMany({ where: { equipmentId } });
    await prisma.equipment.deleteMany({ where: { id: equipmentId } });
  }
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
});

afterEach(cleanupEquipment);

afterAll(async () => {
  await prisma.category.deleteMany({ where: { id: categoryId } });
  await prisma.user.deleteMany({ where: { id: actorId } });
  await prisma.$disconnect();
});

describe("LIT-23 — validation", () => {
  const EQUIPMENT_ID = "ckx1234567890abcdefghijkl";

  it("accepte un plan valide et convertit une date vide en absence de date", () => {
    const parsed = createMaintenancePlanSchema.safeParse({
      equipmentId: EQUIPMENT_ID,
      intervalMonths: 6,
      lastDoneAt: "",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.intervalMonths).toBe(6);
      expect(parsed.data.lastDoneAt).toBeUndefined();
    }
  });

  it("refuse une périodicité hors 1..60, non entière ou invalide", () => {
    for (const bad of [0, 61, 2.5, "abc", null, undefined]) {
      const parsed = createMaintenancePlanSchema.safeParse({
        equipmentId: EQUIPMENT_ID,
        intervalMonths: bad,
      });
      expect(parsed.success).toBe(false);
    }
  });

  it("refuse un identifiant de matériel ou une date invalide", () => {
    expect(
      createMaintenancePlanSchema.safeParse({ equipmentId: "pas-un-cuid", intervalMonths: 3 })
        .success,
    ).toBe(false);
    expect(
      createMaintenancePlanSchema.safeParse({
        equipmentId: EQUIPMENT_ID,
        intervalMonths: 3,
        lastDoneAt: "2026-13-40",
      }).success,
    ).toBe(false);
  });

  it("valide le statut actif/inactif d'un plan", () => {
    expect(updateMaintenancePlanSchema.safeParse({ isActive: false }).success).toBe(true);
    expect(updateMaintenancePlanSchema.safeParse({ isActive: "non" }).success).toBe(false);
    expect(updateMaintenancePlanSchema.safeParse({}).success).toBe(false);
  });
});

describe("LIT-23 — calcul des échéances", () => {
  it("ajoute des mois en UTC en bornant au dernier jour du mois cible", () => {
    expect(addMonthsUtc(new Date("2026-01-31T00:00:00.000Z"), 1).toISOString()).toBe(
      "2026-02-28T00:00:00.000Z",
    );
    expect(addMonthsUtc(new Date("2024-01-31T00:00:00.000Z"), 1).toISOString()).toBe(
      "2024-02-29T00:00:00.000Z",
    );
    expect(addMonthsUtc(new Date("2026-11-30T00:00:00.000Z"), 3).toISOString()).toBe(
      "2027-02-28T00:00:00.000Z",
    );
    expect(addMonthsUtc(new Date("2026-12-15T00:00:00.000Z"), 12).toISOString()).toBe(
      "2027-12-15T00:00:00.000Z",
    );
  });
});

describe("LIT-23 — créer et lister les plans", () => {
  it("crée un plan avec nextDueAt = lastDoneAt + N mois et journalise dans la même transaction", async () => {
    const equipment = await makeEquipment("CREER");
    const plan = await createMaintenancePlan(
      { equipmentId: equipment.id, intervalMonths: 3, lastDoneAt: "2026-01-15" },
      actorId,
    );

    expect(plan.equipmentId).toBe(equipment.id);
    expect(plan.intervalMonths).toBe(3);
    expect(plan.isActive).toBe(true);
    expect(plan.lastDoneAt?.toISOString()).toBe("2026-01-15T00:00:00.000Z");
    expect(plan.nextDueAt.toISOString()).toBe("2026-04-15T00:00:00.000Z");

    const trace = await prisma.auditLog.findFirst({
      where: { entityType: "Equipment", entityId: equipment.id, action: "MAINTENANCE_PLAN_CREATE" },
    });
    expect(trace).not.toBeNull();
  });

  it("sans dernière maintenance, la première échéance est aujourd'hui + N mois", async () => {
    const equipment = await makeEquipment("DEFAUT");
    const plan = await createMaintenancePlan({ equipmentId: equipment.id, intervalMonths: 2 }, actorId);

    expect(plan.lastDoneAt).toBeNull();
    const expected = addMonthsUtc(startOfUtcDay(new Date()), 2);
    expect(plan.nextDueAt.toISOString()).toBe(expected.toISOString());
  });

  it("refuse un second plan actif pour le même matériel", async () => {
    const equipment = await makeEquipment("DOUBLE");
    await createMaintenancePlan({ equipmentId: equipment.id, intervalMonths: 6 }, actorId);

    const error = await apiError(
      createMaintenancePlan({ equipmentId: equipment.id, intervalMonths: 12 }, actorId),
    );
    expect(error.status).toBe(409);
    expect(error.code).toBe("PLAN_ALREADY_EXISTS");
  });

  it("refuse un matériel archivé et une dernière maintenance dans le futur", async () => {
    const archived = await makeEquipment("ARCHIVE", true);
    const archivedError = await apiError(
      createMaintenancePlan({ equipmentId: archived.id, intervalMonths: 6 }, actorId),
    );
    expect(archivedError.status).toBe(409);
    expect(archivedError.code).toBe("EQUIPMENT_ARCHIVED");

    const equipment = await makeEquipment("FUTUR");
    const tomorrow = dayInput(new Date(Date.now() + 2 * DAY_MS));
    const futureError = await apiError(
      createMaintenancePlan(
        { equipmentId: equipment.id, intervalMonths: 6, lastDoneAt: tomorrow },
        actorId,
      ),
    );
    expect(futureError.status).toBe(422);
    expect(futureError.code).toBe("VALIDATION_ERROR");
  });

  it("liste les plans avec leur matériel, actifs d'abord", async () => {
    const first = await makeEquipment("LISTE-A");
    const second = await makeEquipment("LISTE-B");
    const active = await createMaintenancePlan({ equipmentId: first.id, intervalMonths: 6 }, actorId);
    const inactive = await createMaintenancePlan({ equipmentId: second.id, intervalMonths: 3 }, actorId);
    await setMaintenancePlanActive(inactive.id, false, actorId);

    const plans = await listMaintenancePlans();
    const ours = plans.filter((plan) => equipmentIds.includes(plan.equipmentId));
    expect(ours.map((plan) => plan.id)).toEqual([active.id, inactive.id]);
    expect(ours[0]?.equipment.reference).toBe(first.reference);
    expect(ours[1]?.isActive).toBe(false);
  });

  it("active et désactive un plan avec audit, 404 si inconnu", async () => {
    const equipment = await makeEquipment("TOGGLE");
    const plan = await createMaintenancePlan({ equipmentId: equipment.id, intervalMonths: 6 }, actorId);

    const off = await setMaintenancePlanActive(plan.id, false, actorId);
    expect(off.isActive).toBe(false);
    const trace = await prisma.auditLog.findFirst({
      where: { entityType: "Equipment", entityId: equipment.id, action: "MAINTENANCE_PLAN_UPDATE" },
    });
    expect(trace).not.toBeNull();

    const on = await setMaintenancePlanActive(plan.id, true, actorId);
    expect(on.isActive).toBe(true);

    const missing = await apiError(setMaintenancePlanActive("plan-inconnu", false, actorId));
    expect(missing.status).toBe(404);
  });
});

describe("LIT-23 — tâche à l'échéance", () => {
  const NOW = new Date("2025-01-15T09:00:00.000Z");

  it("crée une intervention PREVENTIVE OPEN datée de l'échéance, une seule fois", async () => {
    const equipment = await makeEquipment("ECHEANCE");
    await prisma.maintenancePlan.create({
      data: {
        equipmentId: equipment.id,
        intervalMonths: 6,
        lastDoneAt: new Date("2024-07-10T00:00:00.000Z"),
        nextDueAt: new Date("2025-01-10T00:00:00.000Z"),
      },
    });

    const first = await ensureDuePreventiveInterventions(NOW);
    expect(first.created).toBe(1);

    const created = await prisma.intervention.findMany({ where: { equipmentId: equipment.id } });
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      type: "PREVENTIVE",
      status: "OPEN",
      date: new Date("2025-01-10T00:00:00.000Z"),
    });
    expect(created[0]?.description).toContain("tous les 6 mois");

    const trace = await prisma.auditLog.findFirst({
      where: {
        entityType: "Equipment",
        entityId: equipment.id,
        action: "INTERVENTION_PREVENTIVE_DUE",
      },
    });
    expect(trace).not.toBeNull();

    const second = await ensureDuePreventiveInterventions(NOW);
    expect(second.created).toBe(0);
    expect(await prisma.intervention.count({ where: { equipmentId: equipment.id } })).toBe(1);
  });

  it("ne crée rien avant l'échéance, pour un plan inactif, un matériel archivé ou une préventive déjà ouverte", async () => {
    const notDue = await makeEquipment("PAS-DU");
    await prisma.maintenancePlan.create({
      data: {
        equipmentId: notDue.id,
        intervalMonths: 6,
        nextDueAt: new Date("2025-01-16T00:00:00.000Z"),
      },
    });

    const inactive = await makeEquipment("INACTIF");
    await prisma.maintenancePlan.create({
      data: {
        equipmentId: inactive.id,
        intervalMonths: 6,
        nextDueAt: new Date("2025-01-10T00:00:00.000Z"),
        isActive: false,
      },
    });

    const archived = await makeEquipment("ARCHIVE", true);
    await prisma.maintenancePlan.create({
      data: {
        equipmentId: archived.id,
        intervalMonths: 6,
        nextDueAt: new Date("2025-01-10T00:00:00.000Z"),
      },
    });

    const alreadyOpen = await makeEquipment("DEJA-OUVERT");
    await prisma.maintenancePlan.create({
      data: {
        equipmentId: alreadyOpen.id,
        intervalMonths: 6,
        nextDueAt: new Date("2025-01-10T00:00:00.000Z"),
      },
    });
    await prisma.intervention.create({
      data: {
        equipmentId: alreadyOpen.id,
        type: "PREVENTIVE",
        status: "OPEN",
        description: "Déjà planifiée.",
      },
    });

    const result = await ensureDuePreventiveInterventions(NOW);
    expect(result.created).toBe(0);
    expect(await prisma.intervention.count({ where: { equipmentId: notDue.id } })).toBe(0);
    expect(await prisma.intervention.count({ where: { equipmentId: inactive.id } })).toBe(0);
    expect(await prisma.intervention.count({ where: { equipmentId: archived.id } })).toBe(0);
    expect(await prisma.intervention.count({ where: { equipmentId: alreadyOpen.id } })).toBe(1);
  });

  it("clôturer la tâche préventive avance le plan (lastDoneAt, nextDueAt = +N mois)", async () => {
    const equipment = await makeEquipment("CLOTURE");
    const now = new Date();
    await prisma.maintenancePlan.create({
      data: {
        equipmentId: equipment.id,
        intervalMonths: 3,
        nextDueAt: new Date(now.getTime() - DAY_MS),
      },
    });

    await ensureDuePreventiveInterventions(now);
    const task = await prisma.intervention.findFirstOrThrow({
      where: { equipmentId: equipment.id, type: "PREVENTIVE", status: "OPEN" },
    });

    const closed = await closeIntervention(
      task.id,
      { result: "Contrôle visuel et nettoyage terminés." },
      actorId,
    );
    expect(closed.status).toBe("CLOSED");

    const plan = await prisma.maintenancePlan.findFirstOrThrow({ where: { equipmentId: equipment.id } });
    const expectedDay = startOfUtcDay(now);
    expect(plan.lastDoneAt?.toISOString()).toBe(expectedDay.toISOString());
    expect(plan.nextDueAt.toISOString()).toBe(addMonthsUtc(expectedDay, 3).toISOString());

    const advanceTrace = await prisma.auditLog.findFirst({
      where: { entityType: "Equipment", entityId: equipment.id, action: "MAINTENANCE_PLAN_ADVANCE" },
    });
    expect(advanceTrace).not.toBeNull();

    const equipmentRow = await prisma.equipment.findUniqueOrThrow({ where: { id: equipment.id } });
    expect(equipmentRow.status).toBe("AVAILABLE");

    const rerun = await ensureDuePreventiveInterventions(new Date());
    expect(rerun.created).toBe(0);
    expect(await prisma.intervention.count({ where: { equipmentId: equipment.id } })).toBe(1);
  });

  it("clôturer une corrective ne modifie pas le plan", async () => {
    const equipment = await makeEquipment("CORRECTIVE");
    const nextDue = new Date(Date.now() + 15 * DAY_MS);
    const plan = await prisma.maintenancePlan.create({
      data: { equipmentId: equipment.id, intervalMonths: 6, nextDueAt: nextDue },
    });
    const corrective = await prisma.intervention.create({
      data: { equipmentId: equipment.id, type: "CORRECTIVE", status: "OPEN", description: "Panne." },
    });

    await closeIntervention(corrective.id, { result: "Réparé." }, actorId);
    const stored = await prisma.maintenancePlan.findUniqueOrThrow({ where: { id: plan.id } });
    expect(stored.lastDoneAt).toBeNull();
    expect(stored.nextDueAt.toISOString()).toBe(nextDue.toISOString());
  });

  it("enregistrer une préventive avance le plan, une date antérieure ne le fait pas reculer", async () => {
    const equipment = await makeEquipment("ENREGISTRER");
    const doneDay = daysAgo(10);
    const olderDay = daysAgo(20);
    await createMaintenancePlan(
      { equipmentId: equipment.id, intervalMonths: 3, lastDoneAt: dayInput(daysAgo(120)) },
      actorId,
    );

    await recordIntervention(
      {
        equipmentId: equipment.id,
        type: "PREVENTIVE",
        date: dayInput(doneDay),
        result: "Étalonnage périodique réalisé.",
      },
      actorId,
    );
    const advanced = await prisma.maintenancePlan.findFirstOrThrow({
      where: { equipmentId: equipment.id },
    });
    expect(advanced.lastDoneAt?.toISOString()).toBe(doneDay.toISOString());
    expect(advanced.nextDueAt.toISOString()).toBe(addMonthsUtc(doneDay, 3).toISOString());

    await recordIntervention(
      {
        equipmentId: equipment.id,
        type: "PREVENTIVE",
        date: dayInput(olderDay),
        result: "Ancienne intervention préventive.",
      },
      actorId,
    );
    const unchanged = await prisma.maintenancePlan.findUniqueOrThrow({ where: { id: advanced.id } });
    expect(unchanged.lastDoneAt?.toISOString()).toBe(doneDay.toISOString());
    expect(unchanged.nextDueAt.toISOString()).toBe(advanced.nextDueAt.toISOString());
  });

  it("clôturer une tâche due après qu'une préventive a déjà avancé le plan n'avance pas deux fois", async () => {
    const equipment = await makeEquipment("DOUBLE-AVANCE");
    const now = new Date();
    await prisma.maintenancePlan.create({
      data: {
        equipmentId: equipment.id,
        intervalMonths: 3,
        nextDueAt: new Date(now.getTime() - DAY_MS),
      },
    });
    await ensureDuePreventiveInterventions(now);
    const task = await prisma.intervention.findFirstOrThrow({
      where: { equipmentId: equipment.id, type: "PREVENTIVE", status: "OPEN" },
    });

    const today = startOfUtcDay(now);
    await recordIntervention(
      {
        equipmentId: equipment.id,
        type: "PREVENTIVE",
        date: dayInput(today),
        result: "Maintenance préventive déjà réalisée.",
      },
      actorId,
    );
    const afterRecord = await prisma.maintenancePlan.findFirstOrThrow({
      where: { equipmentId: equipment.id },
    });
    expect(afterRecord.nextDueAt.toISOString()).toBe(addMonthsUtc(today, 3).toISOString());

    await closeIntervention(task.id, { result: "Tâche initiale clôturée." }, actorId);
    const afterClose = await prisma.maintenancePlan.findUniqueOrThrow({ where: { id: afterRecord.id } });
    expect(afterClose.lastDoneAt?.toISOString()).toBe(afterRecord.lastDoneAt?.toISOString());
    expect(afterClose.nextDueAt.toISOString()).toBe(afterRecord.nextDueAt.toISOString());
  });
});
