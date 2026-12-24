import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { OPEN_BREAKDOWNS_WHERE } from "@/lib/services/dashboard";
import { advanceMaintenancePlan } from "@/lib/services/maintenance-plans";
import type {
  CloseInterventionInput,
  RecordInterventionInput,
} from "@/lib/validation/maintenance-admin";

const EQUIPMENT_LITE = { select: { id: true, reference: true, designation: true, status: true, isArchived: true } } as const;

export const INTERVENTION_LIST = {
  id: true,
  type: true,
  status: true,
  date: true,
  closedAt: true,
  description: true,
  technician: true,
  cost: true,
  result: true,
  equipmentId: true,
  equipment: { select: { reference: true, designation: true } },
  reportedBy: { select: { fullName: true } },
} as const;

const INTERVENTION_FILTERS = {
  OPEN: { status: "OPEN" },
  OPEN_BREAKDOWNS: OPEN_BREAKDOWNS_WHERE,
  CLOSED: { status: "CLOSED" },
  ALL: {},
} as const;

/**
 * LIT-17 : liste des interventions. `OPEN_BREAKDOWNS` est la liste qu'ouvre le
 * compteur « Pannes ouvertes » (LIT-22) : les préventives en sont exclues.
 * Seul l'historique est limité : tronquer les ouvertes en cacherait à clôturer.
 */
export function listInterventions(filter: keyof typeof INTERVENTION_FILTERS) {
  return prisma.intervention.findMany({
    where: INTERVENTION_FILTERS[filter],
    orderBy:
      filter === "CLOSED"
        ? { closedAt: "desc" }
        : filter === "ALL"
          ? [{ date: "desc" }, { id: "desc" }]
          : { date: "asc" },
    take: filter === "CLOSED" ? 50 : undefined,
    select: INTERVENTION_LIST,
  });
}

const dateOnly = (value: string) => new Date(`${value}T00:00:00.000Z`);

/**
 * LIT-17 : clôturer une intervention ouverte.
 * Le matériel redevient « disponible » seulement s'il n'a plus d'autre
 * intervention ouverte ; sinon il reste « en panne ». Le tout dans une
 * transaction avec verrou sur le matériel.
 */
export async function closeIntervention(
  interventionId: string,
  input: CloseInterventionInput,
  actorId: string,
) {
  return prisma.$transaction(async (tx) => {
    const ref = await tx.intervention.findUnique({
      where: { id: interventionId },
      select: { equipmentId: true },
    });
    if (!ref) throw new ApiError("NOT_FOUND", 404, "Intervention introuvable.");

    // Verrouille le matériel avant de lire l'état : deux clôtures simultanées
    // se sérialisent et la seconde voit CLOSED (409).
    await tx.$queryRaw`SELECT "id" FROM "Equipment" WHERE "id" = ${ref.equipmentId} FOR UPDATE`;

    const found = await tx.intervention.findUnique({
      where: { id: interventionId },
      select: { id: true, status: true, equipmentId: true, type: true },
    });
    if (!found) throw new ApiError("NOT_FOUND", 404, "Intervention introuvable.");
    if (found.status === "CLOSED") {
      throw new ApiError("INVALID_TRANSITION", 409, "Cette intervention est déjà clôturée.");
    }

    const now = new Date();
    const closed = await tx.intervention.update({
      where: { id: found.id },
      data: {
        status: "CLOSED",
        closedAt: now,
        result: input.result,
        technician: input.technician,
        cost: input.cost,
      },
      select: INTERVENTION_LIST,
    });

    const remainingOpen = await tx.intervention.count({
      where: { equipmentId: found.equipmentId, status: "OPEN", id: { not: found.id } },
    });
    if (remainingOpen === 0) {
      const equipment = await tx.equipment.findUnique({
        where: { id: found.equipmentId },
        select: { status: true },
      });
      if (equipment && (equipment.status === "BROKEN" || equipment.status === "MAINTENANCE")) {
        await tx.equipment.update({
          where: { id: found.equipmentId },
          data: { status: "AVAILABLE", currentUserId: null },
        });
      }
    }

    await audit(tx, {
      userId: actorId,
      action: "INTERVENTION_CLOSE",
      entityType: "Equipment",
      entityId: found.equipmentId,
      payload: {
        interventionId: found.id,
        type: found.type,
        result: input.result,
        cost: input.cost ?? null,
        restored: remainingOpen === 0,
      },
    });

    // LIT-23 : la clôture d'une préventive avance le plan actif du matériel.
    if (found.type === "PREVENTIVE") {
      await advanceMaintenancePlan(tx, {
        equipmentId: found.equipmentId,
        doneAt: now,
        interventionId: found.id,
        actorId,
        onlyIfDue: true,
      });
    }

    return closed;
  });
}

/**
 * LIT-17 : enregistrer une intervention déjà réalisée (réparation ou
 * maintenance préventive) pour garder l'historique. Le matériel n'est pas
 * modifié : c'est un compte rendu.
 */
export async function recordIntervention(input: RecordInterventionInput, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const equipment = await tx.equipment.findUnique({
      where: { id: input.equipmentId },
      select: EQUIPMENT_LITE.select,
    });
    if (!equipment) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    if (equipment.isArchived) {
      throw new ApiError("EQUIPMENT_ARCHIVED", 409, "Ce matériel est archivé.");
    }

    const when = dateOnly(input.date);
    const recorded = await tx.intervention.create({
      data: {
        equipmentId: equipment.id,
        type: input.type,
        status: "CLOSED",
        date: when,
        closedAt: when,
        technician: input.technician,
        cost: input.cost,
        result: input.result,
        description: input.description,
        reportedById: actorId,
      },
      select: INTERVENTION_LIST,
    });

    await audit(tx, {
      userId: actorId,
      action: "INTERVENTION_CLOSE",
      entityType: "Equipment",
      entityId: equipment.id,
      payload: {
        interventionId: recorded.id,
        type: input.type,
        recorded: true,
        result: input.result,
      },
    });

    // LIT-23 : une maintenance préventive enregistrée avance le plan actif.
    if (input.type === "PREVENTIVE") {
      await advanceMaintenancePlan(tx, {
        equipmentId: equipment.id,
        doneAt: when,
        interventionId: recorded.id,
        actorId,
        onlyIfDue: false,
      });
    }

    return recorded;
  });
}
