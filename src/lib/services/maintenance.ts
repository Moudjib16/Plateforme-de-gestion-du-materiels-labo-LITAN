import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import type { Pagination } from "@/lib/pagination";
import type {
  CloseInterventionInput,
  InterventionQuery,
  PlanInput,
  ReportFailureInput,
} from "@/lib/validation/maintenance";

/**
 * Échéance d'un entretien préventif : même jour, `intervalMonths` mois plus tard.
 * Fin de mois bornée (31 janvier + 1 mois = 28/29 février), heure conservée.
 */
export function computeNextDue(lastDoneAt: Date, intervalMonths: number): Date {
  const year = lastDoneAt.getUTCFullYear();
  const month = lastDoneAt.getUTCMonth() + intervalMonths;
  const due = new Date(
    Date.UTC(
      year,
      month,
      1,
      lastDoneAt.getUTCHours(),
      lastDoneAt.getUTCMinutes(),
      lastDoneAt.getUTCSeconds(),
      lastDoneAt.getUTCMilliseconds(),
    ),
  );
  const lastDay = new Date(Date.UTC(due.getUTCFullYear(), due.getUTCMonth() + 1, 0)).getUTCDate();
  due.setUTCDate(Math.min(lastDoneAt.getUTCDate(), lastDay));
  return due;
}

type PlanLike = { isActive: boolean; nextDueAt: Date };

/** Plans actifs dont l'échéance est atteinte. Pur : la liste est fournie par l'appelant. */
export function duePlans<T extends PlanLike>(plans: readonly T[], now: Date): T[] {
  return plans.filter((plan) => plan.isActive && plan.nextDueAt.getTime() <= now.getTime());
}

export async function listInterventions(filters: InterventionQuery, pagination: Pagination) {
  const where: Prisma.InterventionWhereInput = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.equipmentId ? { equipmentId: filters.equipmentId } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.intervention.findMany({
      where,
      orderBy: { date: "desc" },
      skip: pagination.skip,
      take: pagination.take,
      include: { equipment: { select: { id: true, reference: true, designation: true } } },
    }),
    prisma.intervention.count({ where }),
  ]);

  return { items, total };
}

export async function listPlans(pagination: Pagination) {
  const where: Prisma.MaintenancePlanWhereInput = { isActive: true };

  const [items, total] = await Promise.all([
    prisma.maintenancePlan.findMany({
      where,
      orderBy: { nextDueAt: "asc" },
      skip: pagination.skip,
      take: pagination.take,
      include: { equipment: { select: { id: true, reference: true, designation: true } } },
    }),
    prisma.maintenancePlan.count({ where }),
  ]);

  return { items, total };
}

/** LIT-16 : ouvre une intervention corrective et passe le matériel en panne. */
export function reportFailure(input: ReportFailureInput, userId: string) {
  return prisma.$transaction(async (tx) => {
    const equipment = await tx.equipment.findUnique({
      where: { id: input.equipmentId },
      select: { id: true, isArchived: true },
    });
    if (!equipment) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    if (equipment.isArchived) {
      throw new ApiError("CONFLICT", 409, "Ce matériel est archivé.");
    }

    const intervention = await tx.intervention.create({
      data: {
        equipmentId: equipment.id,
        type: "CORRECTIVE",
        status: "OPEN",
        description: input.description,
        photoUrl: input.photoUrl ?? null,
        reportedById: userId,
      },
    });

    await tx.equipment.update({ where: { id: equipment.id }, data: { status: "BROKEN" } });

    await audit(tx, {
      userId,
      action: "INTERVENTION_REPORT",
      entityType: "Intervention",
      entityId: intervention.id,
      payload: { equipmentId: equipment.id, type: "CORRECTIVE" },
    });

    return intervention;
  });
}

/** LIT-17 : clôture, remise en service éventuelle et replanification préventive. */
export function closeIntervention(
  interventionId: string,
  input: CloseInterventionInput,
  userId: string,
) {
  return prisma.$transaction(async (tx) => {
    const intervention = await tx.intervention.findUnique({
      where: { id: interventionId },
      select: { id: true, equipmentId: true, type: true, status: true },
    });
    if (!intervention) throw new ApiError("NOT_FOUND", 404, "Intervention introuvable.");
    if (intervention.status === "CLOSED") {
      throw new ApiError("CONFLICT", 409, "Intervention déjà clôturée.");
    }

    const closedAt = new Date();
    const closed = await tx.intervention.update({
      where: { id: intervention.id },
      data: {
        status: "CLOSED",
        closedAt,
        result: input.result,
        technician: input.technician ?? null,
        cost: input.cost ?? null,
      },
    });

    if (intervention.type === "CORRECTIVE" && input.restores) {
      await tx.equipment.update({
        where: { id: intervention.equipmentId },
        data: { status: "AVAILABLE" },
      });
    }

    if (intervention.type === "PREVENTIVE") {
      const plan = await tx.maintenancePlan.findFirst({
        where: { equipmentId: intervention.equipmentId, isActive: true },
        orderBy: { nextDueAt: "asc" },
      });
      if (plan) {
        await tx.maintenancePlan.update({
          where: { id: plan.id },
          data: { lastDoneAt: closedAt, nextDueAt: computeNextDue(closedAt, plan.intervalMonths) },
        });
      }
    }

    await audit(tx, {
      userId,
      action: "INTERVENTION_CLOSE",
      entityType: "Intervention",
      entityId: closed.id,
      payload: {
        equipmentId: intervention.equipmentId,
        type: intervention.type,
        restores: input.restores,
        cost: input.cost ?? null,
      },
    });

    return closed;
  });
}

/** LIT-23 : crée un plan préventif actif, un seul par matériel. */
export function createPlan(input: PlanInput, userId: string) {
  return prisma.$transaction(async (tx) => {
    const equipment = await tx.equipment.findUnique({
      where: { id: input.equipmentId },
      select: { id: true, isArchived: true },
    });
    if (!equipment) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    if (equipment.isArchived) {
      throw new ApiError("CONFLICT", 409, "Ce matériel est archivé.");
    }

    const existing = await tx.maintenancePlan.findFirst({
      where: { equipmentId: equipment.id, isActive: true },
      select: { id: true },
    });
    if (existing) {
      throw new ApiError("CONFLICT", 409, "Un plan actif existe déjà pour ce matériel.");
    }

    const now = new Date();
    const plan = await tx.maintenancePlan.create({
      data: {
        equipmentId: equipment.id,
        intervalMonths: input.intervalMonths,
        nextDueAt: computeNextDue(now, input.intervalMonths),
      },
    });

    await audit(tx, {
      userId,
      action: "MAINTENANCE_PLAN_CREATE",
      entityType: "MaintenancePlan",
      entityId: plan.id,
      payload: { equipmentId: equipment.id, intervalMonths: input.intervalMonths },
    });

    return plan;
  });
}
