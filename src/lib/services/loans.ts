import type { EquipmentStatus } from "@prisma/client";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import type { CreateLoanInput } from "@/lib/validation/loan";

/**
 * LIT-10 : demander un emprunt. La demande naît « en attente » ; le matériel ne
 * change ni d'état ni de détenteur avant la validation (LIT-11).
 *
 * Chevauchement : docs/DATA-MODEL.md interdit deux emprunts `APPROVED` qui se
 * chevauchent sur le même matériel. La vérification se fait dans la transaction,
 * après un verrou `FOR UPDATE` sur la ligne du matériel : deux écritures
 * simultanées passent l'une après l'autre et la seconde voit l'état réel.
 * Les demandes en attente ne se bloquent pas entre elles : c'est la validation
 * qui départage, et elle refait le contrôle.
 */
const NOT_LOANABLE: readonly EquipmentStatus[] = ["ASSIGNED", "ARCHIVED", "BROKEN"];

/** Un matériel affecté, en panne ou archivé ne se demande pas. */
export function isLoanable(equipment: { isArchived: boolean; status: EquipmentStatus }) {
  return !equipment.isArchived && !NOT_LOANABLE.includes(equipment.status);
}

const LOAN_SELECT = {
  id: true,
  equipmentId: true,
  requesterId: true,
  startDate: true,
  endDate: true,
  status: true,
  createdAt: true,
} as const;

const dayFormat = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC" });

function formatDay(value: Date) {
  return dayFormat.format(value);
}

function atUtcMidnight(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

export async function requestLoan(input: CreateLoanInput, requesterId: string) {
  const startDate = atUtcMidnight(input.startDate);
  const endDate = atUtcMidnight(input.endDate);

  return prisma.$transaction(async (tx) => {
    // Sérialise les demandes du même matériel. La ligne doit exister : un
    // identifiant inconnu ne verrouille rien et donne un 404 explicite.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Equipment" WHERE "id" = ${input.equipmentId} FOR UPDATE
    `;
    if (locked.length === 0) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");

    const equipment = await tx.equipment.findUnique({
      where: { id: input.equipmentId },
      select: { reference: true, isArchived: true, status: true },
    });
    if (!equipment) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    if (!isLoanable(equipment)) {
      throw new ApiError(
        "EQUIPMENT_NOT_LOANABLE",
        409,
        "Ce matériel est affecté, en panne ou archivé : il ne peut pas être emprunté.",
      );
    }

    const overlap = await tx.loan.findFirst({
      where: {
        equipmentId: input.equipmentId,
        status: "APPROVED",
        startDate: { lte: endDate },
        endDate: { gte: startDate },
      },
      orderBy: { startDate: "asc" },
      select: { startDate: true, endDate: true },
    });
    if (overlap) {
      throw new ApiError(
        "LOAN_OVERLAP",
        409,
        `Ce matériel est déjà emprunté du ${formatDay(overlap.startDate)} au ${formatDay(overlap.endDate)}.`,
      );
    }

    const loan = await tx.loan.create({
      data: { equipmentId: input.equipmentId, requesterId, startDate, endDate, status: "PENDING" },
      select: LOAN_SELECT,
    });

    await audit(tx, {
      userId: requesterId,
      action: "LOAN_REQUEST",
      entityType: "Loan",
      entityId: loan.id,
      payload: {
        equipmentId: input.equipmentId,
        reference: equipment.reference,
        startDate: input.startDate,
        endDate: input.endDate,
      },
    });

    return loan;
  });
}

/** LIT-10 : périodes déjà validées (sans les noms) et demandes en attente du membre. */
export async function listEquipmentLoans(equipmentId: string, requesterId: string) {
  const [reserved, pending] = await prisma.$transaction([
    prisma.loan.findMany({
      where: { equipmentId, status: "APPROVED" },
      orderBy: { startDate: "asc" },
      select: { id: true, startDate: true, endDate: true },
    }),
    prisma.loan.findMany({
      where: { equipmentId, requesterId, status: "PENDING" },
      orderBy: { startDate: "asc" },
      select: { id: true, startDate: true, endDate: true },
    }),
  ]);
  return { reserved, pending };
}
