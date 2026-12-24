import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import type { CreatePlanInput, CompletePlanInput } from "@/lib/validation/maintenance-plan";

/** Ajoute des mois en UTC, en bornant au dernier jour du mois (31 janv. + 1 mois → 28/29 févr.). */
export function addMonthsUtc(date: Date, months: number): Date {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return target;
}

/** Date du jour à minuit UTC : une échéance ne dépend pas de l'heure de la requête. */
export function todayUtc(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function computeNextDue(from: Date, intervalMonths: number): Date {
  return addMonthsUtc(from, intervalMonths);
}

export function isPlanDue(plan: { nextDueAt: Date }, now = new Date()): boolean {
  return plan.nextDueAt.getTime() <= now.getTime();
}

const PLAN_SELECT = {
  id: true,
  equipmentId: true,
  intervalMonths: true,
  lastDoneAt: true,
  nextDueAt: true,
  isActive: true,
  equipment: { select: { reference: true, designation: true, status: true } },
} as const;

export type PlanItem = {
  id: string;
  equipmentId: string;
  intervalMonths: number;
  lastDoneAt: Date | null;
  nextDueAt: Date;
  isActive: boolean;
  equipment: { reference: string; designation: string; status: string };
  due: boolean;
};

/**
 * LIT-23 : « Tous les N mois, une tâche de maintenance apparaît à l'échéance ».
 * Appelée au chargement de la page (pas de cron en S4) : pour chaque plan actif
 * échu, crée UNE intervention préventive ouverte s'il n'en existe pas déjà une.
 * Verrou sur le matériel : deux chargements simultanés n'en créent qu'une.
 */
export async function ensureDueTasks(now = new Date()): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const duePlans = await tx.maintenancePlan.findMany({
      where: { isActive: true, nextDueAt: { lte: now } },
      select: { id: true, equipmentId: true, intervalMonths: true, nextDueAt: true },
    });

    let created = 0;
    for (const plan of duePlans) {
      await tx.$queryRaw`SELECT "id" FROM "Equipment" WHERE "id" = ${plan.equipmentId} FOR UPDATE`;

      const existing = await tx.intervention.findFirst({
        where: { equipmentId: plan.equipmentId, type: "PREVENTIVE", status: "OPEN" },
        select: { id: true },
      });
      if (existing) continue;

      const intervention = await tx.intervention.create({
        data: {
          equipmentId: plan.equipmentId,
          type: "PREVENTIVE",
          status: "OPEN",
          date: now,
          description: `Maintenance préventive périodique à réaliser (tous les ${plan.intervalMonths} mois).`,
        },
        select: { id: true },
      });
      await audit(tx, {
        action: "MAINTENANCE_PLAN_DUE",
        entityType: "MaintenancePlan",
        entityId: plan.id,
        payload: {
          equipmentId: plan.equipmentId,
          interventionId: intervention.id,
          nextDueAt: plan.nextDueAt.toISOString(),
        },
      });
      created += 1;
    }
    return created;
  });
}

/** Plans actifs, échéance la plus proche d'abord ; les tâches échues sont créées au passage. */
export async function listPlans(now = new Date()): Promise<PlanItem[]> {
  await ensureDueTasks(now);
  const plans = await prisma.maintenancePlan.findMany({
    where: { isActive: true },
    orderBy: { nextDueAt: "asc" },
    select: PLAN_SELECT,
  });
  return plans.map((plan) => ({ ...plan, due: isPlanDue(plan, now) }));
}

export async function createPlan(input: CreatePlanInput, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const equipment = await tx.equipment.findUnique({
      where: { id: input.equipmentId },
      select: { id: true, reference: true, isArchived: true },
    });
    if (!equipment) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    if (equipment.isArchived) {
      throw new ApiError("EQUIPMENT_ARCHIVED", 409, "Ce matériel est archivé.");
    }

    const existing = await tx.maintenancePlan.findFirst({
      where: { equipmentId: equipment.id, isActive: true },
      select: { id: true },
    });
    if (existing) {
      throw new ApiError(
        "PLAN_EXISTS",
        409,
        "Un plan préventif actif existe déjà pour ce matériel.",
      );
    }

    const now = new Date();
    const created = await tx.maintenancePlan.create({
      data: {
        equipmentId: equipment.id,
        intervalMonths: input.intervalMonths,
        nextDueAt: computeNextDue(todayUtc(now), input.intervalMonths),
      },
      select: PLAN_SELECT,
    });
    await audit(tx, {
      userId: actorId,
      action: "MAINTENANCE_PLAN_CREATE",
      entityType: "MaintenancePlan",
      entityId: created.id,
      payload: {
        equipmentId: equipment.id,
        reference: equipment.reference,
        intervalMonths: input.intervalMonths,
        nextDueAt: created.nextDueAt.toISOString(),
      },
    });
    return created;
  });
}

/**
 * LIT-23 : entretien préventif réalisé. Clôt la tâche préventive ouverte s'il
 * y en a une, sinon enregistre le compte rendu, puis décale l'échéance de N mois.
 */
export async function completePlan(planId: string, input: CompletePlanInput, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const plan = await tx.maintenancePlan.findUnique({
      where: { id: planId },
      select: { id: true, equipmentId: true, intervalMonths: true, isActive: true, equipment: { select: { reference: true } } },
    });
    if (!plan) throw new ApiError("NOT_FOUND", 404, "Plan préventif introuvable.");
    if (!plan.isActive) throw new ApiError("PLAN_INACTIVE", 409, "Ce plan est désactivé.");

    await tx.$queryRaw`SELECT "id" FROM "Equipment" WHERE "id" = ${plan.equipmentId} FOR UPDATE`;

    const now = new Date();
    const openTask = await tx.intervention.findFirst({
      where: { equipmentId: plan.equipmentId, type: "PREVENTIVE", status: "OPEN" },
      orderBy: { date: "asc" },
      select: { id: true },
    });

    if (openTask) {
      await tx.intervention.update({
        where: { id: openTask.id },
        data: {
          status: "CLOSED",
          closedAt: now,
          result: input.result,
          technician: input.technician,
          cost: input.cost,
        },
      });
    } else {
      await tx.intervention.create({
        data: {
          equipmentId: plan.equipmentId,
          type: "PREVENTIVE",
          status: "CLOSED",
          date: now,
          closedAt: now,
          result: input.result,
          technician: input.technician,
          cost: input.cost,
          description: `Maintenance préventive réalisée (tous les ${plan.intervalMonths} mois).`,
          reportedById: actorId,
        },
      });
    }

    const updated = await tx.maintenancePlan.update({
      where: { id: plan.id },
      data: { lastDoneAt: now, nextDueAt: computeNextDue(todayUtc(now), plan.intervalMonths) },
      select: PLAN_SELECT,
    });
    await audit(tx, {
      userId: actorId,
      action: "MAINTENANCE_PLAN_COMPLETE",
      entityType: "MaintenancePlan",
      entityId: plan.id,
      payload: {
        equipmentId: plan.equipmentId,
        reference: plan.equipment.reference,
        result: input.result,
        cost: input.cost ?? null,
        nextDueAt: updated.nextDueAt.toISOString(),
        closedTaskId: openTask?.id ?? null,
      },
    });
    return updated;
  });
}

/** Désactive un plan (le matériel n'a plus de préventif périodique). */
export async function deactivatePlan(planId: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const plan = await tx.maintenancePlan.findUnique({
      where: { id: planId },
      select: { id: true, isActive: true, equipmentId: true },
    });
    if (!plan) throw new ApiError("NOT_FOUND", 404, "Plan préventif introuvable.");
    if (!plan.isActive) return plan;

    const updated = await tx.maintenancePlan.update({
      where: { id: plan.id },
      data: { isActive: false },
      select: { id: true, equipmentId: true, isActive: true },
    });
    await audit(tx, {
      userId: actorId,
      action: "MAINTENANCE_PLAN_DEACTIVATE",
      entityType: "MaintenancePlan",
      entityId: plan.id,
      payload: { equipmentId: plan.equipmentId },
    });
    return updated;
  });
}
