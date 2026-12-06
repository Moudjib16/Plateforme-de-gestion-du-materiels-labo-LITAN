import type { LoanStatus, Prisma, ReturnCondition } from "@prisma/client";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import type { Pagination } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import type { CreateLoanInput } from "@/lib/validation/loan";

/**
 * Seules arêtes admises (docs/DATA-MODEL.md) :
 * PENDING → approve | reject | cancel, APPROVED → return.
 */
export type LoanAction = "approve" | "reject" | "cancel" | "return";

const TRANSITIONS: Record<LoanStatus, readonly LoanAction[]> = {
  PENDING: ["approve", "reject", "cancel"],
  APPROVED: ["return"],
  REJECTED: [],
  RETURNED: [],
  CANCELLED: [],
};

export function canTransition(from: LoanStatus, action: LoanAction): boolean {
  return TRANSITIONS[from].includes(action);
}

/** Périodes fermées [start, end] : deux emprunts qui se touchent le même jour se chevauchent. */
export function rangesOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

const LOAN_INCLUDE = {
  equipment: { select: { id: true, designation: true, reference: true } },
  requester: { select: { id: true, fullName: true } },
  validatedBy: { select: { id: true, fullName: true } },
} satisfies Prisma.LoanInclude;

export type LoanWithRelations = Prisma.LoanGetPayload<{ include: typeof LOAN_INCLUDE }>;

/**
 * Verrouille la ligne matériel pour sérialiser demande et validation :
 * sans lui, deux demandes simultanées passent toutes les deux le test de chevauchement.
 */
async function lockEquipment(tx: Prisma.TransactionClient, equipmentId: string) {
  await tx.$queryRaw`SELECT id FROM "Equipment" WHERE id = ${equipmentId} FOR UPDATE`;
}

export async function requestLoan(
  requesterId: string,
  input: CreateLoanInput,
  ip?: string | null,
) {
  return prisma.$transaction(async (tx) => {
    await lockEquipment(tx, input.equipmentId);

    const equipment = await tx.equipment.findUnique({
      where: { id: input.equipmentId },
      select: { id: true, status: true, isArchived: true },
    });
    if (!equipment || equipment.isArchived) {
      throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    }
    if (equipment.status !== "AVAILABLE") {
      throw new ApiError(
        "EQUIPMENT_UNAVAILABLE",
        409,
        "Ce matériel n'est pas disponible à l'emprunt.",
      );
    }

    const overlapping = await tx.loan.findFirst({
      where: {
        equipmentId: equipment.id,
        status: "APPROVED",
        startDate: { lte: input.endDate },
        endDate: { gte: input.startDate },
      },
      select: { id: true },
    });
    if (overlapping) {
      throw new ApiError(
        "LOAN_OVERLAP",
        409,
        "Un emprunt validé couvre déjà cette période pour ce matériel.",
      );
    }

    const created = await tx.loan.create({
      data: {
        equipmentId: equipment.id,
        requesterId,
        startDate: input.startDate,
        endDate: input.endDate,
      },
      include: LOAN_INCLUDE,
    });

    await audit(tx, {
      userId: requesterId,
      action: "LOAN_REQUEST",
      entityType: "Loan",
      entityId: created.id,
      payload: {
        equipmentId: equipment.id,
        startDate: input.startDate.toISOString(),
        endDate: input.endDate.toISOString(),
      },
      ip,
    });

    return created;
  });
}

export async function approveLoan(id: string, validatorId: string, ip?: string | null) {
  return prisma.$transaction(async (tx) => {
    const loan = await tx.loan.findUnique({
      where: { id },
      select: { id: true, equipmentId: true, requesterId: true },
    });
    if (!loan) throw new ApiError("NOT_FOUND", 404, "Demande d'emprunt introuvable.");

    await lockEquipment(tx, loan.equipmentId);

    // Relecture après verrou : une validation concurrente a pu passer.
    const current = await tx.loan.findUniqueOrThrow({
      where: { id },
      select: { status: true },
    });
    if (!canTransition(current.status, "approve")) {
      throw new ApiError(
        "INVALID_TRANSITION",
        409,
        "Cette demande a déjà été traitée.",
      );
    }

    const equipment = await tx.equipment.findUniqueOrThrow({
      where: { id: loan.equipmentId },
      select: { status: true },
    });
    if (equipment.status !== "AVAILABLE") {
      throw new ApiError(
        "EQUIPMENT_UNAVAILABLE",
        409,
        "Ce matériel n'est plus disponible.",
      );
    }

    await tx.loan.update({
      where: { id },
      data: { status: "APPROVED", validatedById: validatorId, validatedAt: new Date() },
    });
    await tx.equipment.update({
      where: { id: loan.equipmentId },
      data: { status: "LOANED", currentUserId: loan.requesterId },
    });

    await audit(tx, {
      userId: validatorId,
      action: "LOAN_APPROVE",
      entityType: "Loan",
      entityId: id,
      payload: { equipmentId: loan.equipmentId, requesterId: loan.requesterId },
      ip,
    });

    return tx.loan.findUniqueOrThrow({ where: { id }, include: LOAN_INCLUDE });
  });
}

export async function rejectLoan(
  id: string,
  validatorId: string,
  reason: string,
  ip?: string | null,
) {
  return prisma.$transaction(async (tx) => {
    const loan = await tx.loan.findUnique({ where: { id }, select: { status: true } });
    if (!loan) throw new ApiError("NOT_FOUND", 404, "Demande d'emprunt introuvable.");

    if (!canTransition(loan.status, "reject")) {
      throw new ApiError(
        "INVALID_TRANSITION",
        409,
        "Cette demande a déjà été traitée.",
      );
    }

    const updated = await tx.loan.update({
      where: { id },
      data: {
        status: "REJECTED",
        rejectReason: reason,
        validatedById: validatorId,
        validatedAt: new Date(),
      },
      include: LOAN_INCLUDE,
    });

    await audit(tx, {
      userId: validatorId,
      action: "LOAN_REJECT",
      entityType: "Loan",
      entityId: id,
      payload: { reason },
      ip,
    });

    return updated;
  });
}

export async function returnLoan(
  id: string,
  actorId: string,
  returnCondition: ReturnCondition,
  ip?: string | null,
) {
  return prisma.$transaction(async (tx) => {
    const loan = await tx.loan.findUnique({
      where: { id },
      select: { id: true, equipmentId: true, status: true },
    });
    if (!loan) throw new ApiError("NOT_FOUND", 404, "Emprunt introuvable.");

    await lockEquipment(tx, loan.equipmentId);

    const current = await tx.loan.findUniqueOrThrow({
      where: { id },
      select: { status: true },
    });
    if (!canTransition(current.status, "return")) {
      throw new ApiError(
        "INVALID_TRANSITION",
        409,
        "Seul un emprunt validé peut être retourné.",
      );
    }

    await tx.loan.update({
      where: { id },
      data: { status: "RETURNED", returnedAt: new Date(), returnCondition },
    });
    await tx.equipment.update({
      where: { id: loan.equipmentId },
      data: {
        status: returnCondition === "BROKEN" ? "BROKEN" : "AVAILABLE",
        currentUserId: null,
      },
    });

    await audit(tx, {
      userId: actorId,
      action: "LOAN_RETURN",
      entityType: "Loan",
      entityId: id,
      payload: { equipmentId: loan.equipmentId, returnCondition },
      ip,
    });

    return tx.loan.findUniqueOrThrow({ where: { id }, include: LOAN_INCLUDE });
  });
}

export type ListLoansFilters = { status?: LoanStatus; requesterId?: string };

/** Liste partagée par l'API et la page : mêmes filtres, même forme de réponse. */
export async function listLoans(pagination: Pagination, filters: ListLoansFilters) {
  const where: Prisma.LoanWhereInput = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.requesterId ? { requesterId: filters.requesterId } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.loan.findMany({
      where,
      include: LOAN_INCLUDE,
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.loan.count({ where }),
  ]);

  return { items, total };
}
