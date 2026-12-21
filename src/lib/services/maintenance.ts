import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import type { ReportFailureInput } from "@/lib/validation/maintenance";

const INTERVENTION_SELECT = {
  id: true,
  equipmentId: true,
  type: true,
  status: true,
  date: true,
  description: true,
  photoUrl: true,
  reportedById: true,
} as const;

/**
 * LIT-16 : signaler une panne ou une anomalie.
 * Le matériel passe « en panne » et une intervention corrective est ouverte,
 * dans la même transaction que la trace au journal.
 */
export async function reportFailure(input: ReportFailureInput, reporterId: string) {
  return prisma.$transaction(async (tx) => {
    // Sérialise deux signalements simultanés sur le même matériel : un seul passe.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Equipment" WHERE "id" = ${input.equipmentId} FOR UPDATE
    `;
    if (locked.length === 0) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");

    const equipment = await tx.equipment.findUnique({
      where: { id: input.equipmentId },
      select: { id: true, reference: true, designation: true, status: true, isArchived: true },
    });
    if (!equipment) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    if (equipment.isArchived) {
      throw new ApiError("EQUIPMENT_ARCHIVED", 409, "Ce matériel est archivé : il n'est plus maintenu.");
    }
    if (equipment.status === "BROKEN") {
      throw new ApiError(
        "ALREADY_BROKEN",
        409,
        "Une panne est déjà signalée pour ce matériel : elle attend une réparation.",
      );
    }

    const intervention = await tx.intervention.create({
      data: {
        equipmentId: equipment.id,
        type: "CORRECTIVE",
        status: "OPEN",
        description: input.description,
        photoUrl: input.photoUrl,
        reportedById: reporterId,
      },
      select: INTERVENTION_SELECT,
    });

    await tx.equipment.update({
      where: { id: equipment.id },
      data: { status: "BROKEN" },
    });

    // Écrit sur le matériel : la panne apparaît dans son historique (LIT-13).
    await audit(tx, {
      userId: reporterId,
      action: "INTERVENTION_REPORT",
      entityType: "Equipment",
      entityId: equipment.id,
      payload: {
        interventionId: intervention.id,
        reference: equipment.reference,
        description: input.description,
      },
    });

    return intervention;
  });
}

/** Interventions encore ouvertes d'un matériel (affichage sur la fiche). */
export async function listOpenInterventions(equipmentId: string) {
  return prisma.intervention.findMany({
    where: { equipmentId, status: "OPEN" },
    orderBy: { date: "desc" },
    select: {
      id: true,
      type: true,
      date: true,
      description: true,
      reportedBy: { select: { fullName: true } },
    },
  });
}
