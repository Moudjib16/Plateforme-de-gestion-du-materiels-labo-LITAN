import type { Prisma } from "@prisma/client";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { preventivePlans } from "@/lib/i18n/fr";
import { prisma } from "@/lib/prisma";
import type { CreateMaintenancePlanInput } from "@/lib/validation/maintenance-plan";

/**
 * LIT-23 : plans de maintenance préventive périodique.
 * - un seul plan actif par matériel ;
 * - à l'échéance (`nextDueAt <= now`), une intervention `PREVENTIVE OPEN` est
 *   créée une seule fois (contrôle au chargement du tableau de bord et de la
 *   page maintenance, pas de cron) ;
 * - la clôture d'une intervention préventive (ou son enregistrement) avance le
 *   plan : `lastDoneAt` puis `nextDueAt = lastDoneAt + intervalMonths`.
 */
export const PLAN_SELECT = {
  id: true,
  equipmentId: true,
  intervalMonths: true,
  lastDoneAt: true,
  nextDueAt: true,
  isActive: true,
  equipment: {
    select: { id: true, reference: true, designation: true, status: true, isArchived: true },
  },
} as const satisfies Prisma.MaintenancePlanSelect;

export function startOfUtcDay(value: Date) {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
}

/** Ajoute des mois en UTC en bornant au dernier jour du mois cible (31 janv. + 1 = 28/29 févr.). */
export function addMonthsUtc(value: Date, months: number) {
  const targetFirst = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + months, 1));
  const lastDay = new Date(
    Date.UTC(targetFirst.getUTCFullYear(), targetFirst.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return new Date(
    Date.UTC(
      targetFirst.getUTCFullYear(),
      targetFirst.getUTCMonth(),
      Math.min(value.getUTCDate(), lastDay),
    ),
  );
}

export function listMaintenancePlans() {
  return prisma.maintenancePlan.findMany({
    orderBy: [{ isActive: "desc" }, { nextDueAt: "asc" }],
    select: PLAN_SELECT,
  });
}

export async function createMaintenancePlan(input: CreateMaintenancePlanInput, actorId: string) {
  return prisma.$transaction(async (tx) => {
    // Sérialise deux créations simultanées sur le même matériel.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Equipment" WHERE "id" = ${input.equipmentId} FOR UPDATE
    `;
    if (locked.length === 0) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");

    const equipment = await tx.equipment.findUnique({
      where: { id: input.equipmentId },
      select: { id: true, isArchived: true },
    });
    if (!equipment) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    if (equipment.isArchived) {
      throw new ApiError("EQUIPMENT_ARCHIVED", 409, "Ce matériel est archivé.");
    }

    const existing = await tx.maintenancePlan.count({
      where: { equipmentId: equipment.id, isActive: true },
    });
    if (existing > 0) {
      throw new ApiError(
        "PLAN_ALREADY_EXISTS",
        409,
        "Un plan préventif actif existe déjà pour ce matériel.",
      );
    }

    const today = startOfUtcDay(new Date());
    const lastDoneAt = input.lastDoneAt ? new Date(`${input.lastDoneAt}T00:00:00.000Z`) : null;
    if (lastDoneAt && lastDoneAt > today) {
      throw new ApiError("VALIDATION_ERROR", 422, "Données invalides.", [
        {
          field: "lastDoneAt",
          message: "La dernière maintenance ne peut pas être dans le futur.",
        },
      ]);
    }

    const nextDueAt = addMonthsUtc(lastDoneAt ?? today, input.intervalMonths);
    const plan = await tx.maintenancePlan.create({
      data: {
        equipmentId: equipment.id,
        intervalMonths: input.intervalMonths,
        lastDoneAt,
        nextDueAt,
      },
      select: PLAN_SELECT,
    });

    await audit(tx, {
      userId: actorId,
      action: "MAINTENANCE_PLAN_CREATE",
      entityType: "Equipment",
      entityId: equipment.id,
      payload: {
        planId: plan.id,
        intervalMonths: plan.intervalMonths,
        lastDoneAt: lastDoneAt?.toISOString() ?? null,
        nextDueAt: nextDueAt.toISOString(),
      },
    });

    return plan;
  });
}

export async function setMaintenancePlanActive(planId: string, isActive: boolean, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.maintenancePlan.findUnique({
      where: { id: planId },
      select: { id: true, equipmentId: true, isActive: true },
    });
    if (!current) throw new ApiError("NOT_FOUND", 404, "Plan de maintenance introuvable.");

    if (current.isActive === isActive) {
      return tx.maintenancePlan.findUniqueOrThrow({ where: { id: planId }, select: PLAN_SELECT });
    }

    const updated = await tx.maintenancePlan.update({
      where: { id: planId },
      data: { isActive },
      select: PLAN_SELECT,
    });

    await audit(tx, {
      userId: actorId,
      action: "MAINTENANCE_PLAN_UPDATE",
      entityType: "Equipment",
      entityId: current.equipmentId,
      payload: { planId, isActive },
    });

    return updated;
  });
}

type AdvancePlanInput = {
  equipmentId: string;
  doneAt: Date;
  interventionId: string;
  actorId: string;
  /**
   * `true` pour la clôture d'une tâche générée à l'échéance : n'avance le plan
   * que s'il est encore dû (évite une double avance après un enregistrement
   * préventif déjà passé). `false` pour un enregistrement : n'avance que si la
   * date n'est pas antérieure au dernier passage.
   */
  onlyIfDue: boolean;
};

/** À appeler dans la transaction de clôture/enregistrement d'une intervention préventive. */
export async function advanceMaintenancePlan(
  tx: Prisma.TransactionClient,
  input: AdvancePlanInput,
): Promise<{ planId: string; lastDoneAt: Date; nextDueAt: Date } | null> {
  const plan = await tx.maintenancePlan.findFirst({
    where: { equipmentId: input.equipmentId, isActive: true },
    orderBy: { nextDueAt: "asc" },
    select: { id: true, intervalMonths: true, lastDoneAt: true, nextDueAt: true },
  });
  if (!plan) return null;

  const doneDay = startOfUtcDay(input.doneAt);
  if (input.onlyIfDue) {
    if (plan.nextDueAt > input.doneAt) return null;
  } else if (plan.lastDoneAt && doneDay < plan.lastDoneAt) {
    return null;
  }

  const nextDueAt = addMonthsUtc(doneDay, plan.intervalMonths);
  await tx.maintenancePlan.update({
    where: { id: plan.id },
    data: { lastDoneAt: doneDay, nextDueAt },
  });
  await audit(tx, {
    userId: input.actorId,
    action: "MAINTENANCE_PLAN_ADVANCE",
    entityType: "Equipment",
    entityId: input.equipmentId,
    payload: {
      planId: plan.id,
      interventionId: input.interventionId,
      lastDoneAt: doneDay.toISOString(),
      nextDueAt: nextDueAt.toISOString(),
    },
  });

  return { planId: plan.id, lastDoneAt: doneDay, nextDueAt };
}

/**
 * Crée une intervention `PREVENTIVE OPEN` pour chaque plan actif arrivé à
 * échéance, sans doublon. Verrouille le matériel pour se sérialiser avec les
 * autres écritures (clôture, création de plan) ; chaque création est auditée
 * dans la même transaction.
 */
export async function ensureDuePreventiveInterventions(now = new Date()) {
  const candidates = await prisma.maintenancePlan.findMany({
    where: {
      isActive: true,
      nextDueAt: { lte: now },
      equipment: { isArchived: false },
    },
    orderBy: { nextDueAt: "asc" },
    select: { id: true, equipmentId: true },
  });

  let created = 0;
  for (const candidate of candidates) {
    const didCreate = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Equipment" WHERE "id" = ${candidate.equipmentId} FOR UPDATE
      `;
      if (locked.length === 0) return false;

      const plan = await tx.maintenancePlan.findUnique({
        where: { id: candidate.id },
        select: {
          id: true,
          equipmentId: true,
          intervalMonths: true,
          nextDueAt: true,
          isActive: true,
          equipment: { select: { reference: true, isArchived: true } },
        },
      });
      if (
        !plan ||
        !plan.isActive ||
        plan.nextDueAt > now ||
        plan.equipment.isArchived
      ) {
        return false;
      }

      const alreadyOpen = await tx.intervention.count({
        where: { equipmentId: plan.equipmentId, type: "PREVENTIVE", status: "OPEN" },
      });
      if (alreadyOpen > 0) return false;

      const intervention = await tx.intervention.create({
        data: {
          equipmentId: plan.equipmentId,
          type: "PREVENTIVE",
          status: "OPEN",
          date: plan.nextDueAt,
          description: preventivePlans.interventionDescription(plan.intervalMonths),
        },
        select: { id: true },
      });

      await audit(tx, {
        userId: null,
        action: "INTERVENTION_PREVENTIVE_DUE",
        entityType: "Equipment",
        entityId: plan.equipmentId,
        payload: {
          interventionId: intervention.id,
          planId: plan.id,
          intervalMonths: plan.intervalMonths,
          dueAt: plan.nextDueAt.toISOString(),
          reference: plan.equipment.reference,
        },
      });

      return true;
    });
    if (didCreate) created += 1;
  }

  return { created };
}
