import type { EquipmentStatus, LoanStatus, Prisma, ReturnCondition } from "@prisma/client";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import type { MailTransport } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { IN_PROGRESS_LOAN } from "@/lib/services/dashboard";
import type { CreateLoanInput } from "@/lib/validation/loan";
import { notifyLoanDecision } from "./notifications";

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

/** LIT-12 : emprunts validés, à retourner. `scope` restreint un responsable à son équipe. */
export function listLoansInProgress(scope: Prisma.LoanWhereInput = {}) {
  return prisma.loan.findMany({
    where: { ...scope, ...IN_PROGRESS_LOAN },
    orderBy: { startDate: "asc" },
    include: {
      equipment: { select: { reference: true, designation: true } },
      requester: { select: { fullName: true } },
    },
  });
}

/** LIT-11/LIT-12 : seules les demandes en attente se valident/refusent ; seul un emprunt validé se retourne. */
export type LoanAction = "approve" | "reject" | "return";

const TRANSITIONS: Record<LoanStatus, readonly LoanAction[]> = {
  PENDING: ["approve", "reject"],
  APPROVED: ["return"],
  REJECTED: [],
  RETURNED: [],
  CANCELLED: [],
};

export function canTransition(from: LoanStatus, action: LoanAction) {
  return TRANSITIONS[from].includes(action);
}

type ValidatorId = string;

const VALIDATED_SELECT = {
  ...LOAN_SELECT,
  rejectReason: true,
  validatedAt: true,
  validatedById: true,
} as const;

/** Charge la demande et vérifie qu'elle est encore en attente et dans le périmètre du validateur. */
async function loadPendingLoan(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  loanId: string,
  validatorId: ValidatorId,
) {
  const loan = await tx.loan.findUnique({
    where: { id: loanId },
    select: {
      id: true,
      status: true,
      equipmentId: true,
      requesterId: true,
      startDate: true,
      endDate: true,
      requester: { select: { teamId: true, email: true, fullName: true } },
      equipment: { select: { reference: true, designation: true } },
    },
  });
  if (!loan) throw new ApiError("NOT_FOUND", 404, "Demande d'emprunt introuvable.");

  const validator = await tx.user.findUnique({
    where: { id: validatorId },
    select: { role: true, teamId: true },
  });
  if (!validator) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");

  if (!canTransition(loan.status, "approve")) {
    throw new ApiError("INVALID_TRANSITION", 409, "Cette demande a déjà été traitée.");
  }
  // Un responsable d'équipe ne traite que les demandes de son équipe.
  if (validator.role === "TEAM_LEAD" && loan.requester.teamId !== validator.teamId) {
    throw new ApiError(
      "FORBIDDEN",
      403,
      "Cette demande appartient à une autre équipe.",
    );
  }
  return loan;
}

/**
 * LIT-11 : valider une demande. La période est recontrôlée à la validation
 * (deux demandes simultanées peuvent se chevaucher), sous verrou du matériel :
 * le matériel passe « emprunté » et son détenteur devient le demandeur.
 */
export async function approveLoan(
  loanId: string,
  validatorId: ValidatorId,
  options: { mailTransport?: MailTransport } = {},
) {
  const result = await prisma.$transaction(async (tx) => {
    const loan = await loadPendingLoan(tx, loanId, validatorId);

    await tx.$queryRaw`SELECT "id" FROM "Equipment" WHERE "id" = ${loan.equipmentId} FOR UPDATE`;

    const equipment = await tx.equipment.findUnique({
      where: { id: loan.equipmentId },
      select: { status: true, isArchived: true },
    });
    if (!equipment) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    if (!isLoanable(equipment)) {
      throw new ApiError(
        "EQUIPMENT_NOT_LOANABLE",
        409,
        "Ce matériel est affecté, en panne ou archivé : la demande ne peut pas être validée.",
      );
    }

    const overlap = await tx.loan.findFirst({
      where: {
        id: { not: loan.id },
        equipmentId: loan.equipmentId,
        status: "APPROVED",
        startDate: { lte: loan.endDate },
        endDate: { gte: loan.startDate },
      },
      select: { startDate: true, endDate: true },
    });
    if (overlap) {
      throw new ApiError(
        "LOAN_OVERLAP",
        409,
        `Une autre demande est déjà validée du ${formatDay(overlap.startDate)} au ${formatDay(overlap.endDate)}.`,
      );
    }

    const approved = await tx.loan.update({
      where: { id: loan.id },
      data: { status: "APPROVED", validatedById: validatorId, validatedAt: new Date() },
      select: VALIDATED_SELECT,
    });
    await tx.equipment.update({
      where: { id: loan.equipmentId },
      data: { status: "LOANED", currentUserId: loan.requesterId },
    });
    await audit(tx, {
      userId: validatorId,
      action: "LOAN_APPROVE",
      entityType: "Loan",
      entityId: loan.id,
      payload: {
        equipmentId: loan.equipmentId,
        reference: loan.equipment.reference,
        requesterId: loan.requesterId,
        startDate: loan.startDate.toISOString(),
        endDate: loan.endDate.toISOString(),
      },
    });
    return {
      loan: approved,
      notification: {
        loanId: loan.id,
        decision: "APPROVED" as const,
        requesterEmail: loan.requester.email,
        requesterName: loan.requester.fullName,
        equipmentDesignation: loan.equipment.designation,
        equipmentReference: loan.equipment.reference,
        startDate: loan.startDate,
        endDate: loan.endDate,
      },
    };
  });
  await notifyLoanDecision(result.notification, options.mailTransport);
  return result.loan;
}

/** LIT-11 : refuser une demande, motif obligatoire et visible par le demandeur. */
export async function rejectLoan(
  loanId: string,
  validatorId: ValidatorId,
  reason: string,
  options: { mailTransport?: MailTransport } = {},
) {
  const result = await prisma.$transaction(async (tx) => {
    const loan = await loadPendingLoan(tx, loanId, validatorId);

    const rejected = await tx.loan.update({
      where: { id: loan.id },
      data: {
        status: "REJECTED",
        rejectReason: reason,
        validatedById: validatorId,
        validatedAt: new Date(),
      },
      select: VALIDATED_SELECT,
    });
    await audit(tx, {
      userId: validatorId,
      action: "LOAN_REJECT",
      entityType: "Loan",
      entityId: loan.id,
      payload: {
        equipmentId: loan.equipmentId,
        reference: loan.equipment.reference,
        requesterId: loan.requesterId,
        reason,
      },
    });
    return {
      loan: rejected,
      notification: {
        loanId: loan.id,
        decision: "REJECTED" as const,
        requesterEmail: loan.requester.email,
        requesterName: loan.requester.fullName,
        equipmentDesignation: loan.equipment.designation,
        equipmentReference: loan.equipment.reference,
        startDate: loan.startDate,
        endDate: loan.endDate,
        rejectReason: reason,
      },
    };
  });
  await notifyLoanDecision(result.notification, options.mailTransport);
  return result.loan;
}

/** LIT-12 : le retour expose aussi l'état saisi et la date de retour. */
const RETURNED_SELECT = {
  ...LOAN_SELECT,
  rejectReason: true,
  validatedAt: true,
  validatedById: true,
  returnedAt: true,
  returnCondition: true,
} as const;

/** Charge un emprunt validé, avec le périmètre d'équipe du responsable. */
async function loadApprovedLoan(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  loanId: string,
  actorId: string,
) {
  const loan = await tx.loan.findUnique({
    where: { id: loanId },
    select: {
      id: true,
      status: true,
      equipmentId: true,
      requesterId: true,
      startDate: true,
      endDate: true,
      requester: { select: { teamId: true } },
      equipment: { select: { reference: true } },
    },
  });
  if (!loan) throw new ApiError("NOT_FOUND", 404, "Demande d'emprunt introuvable.");

  const actor = await tx.user.findUnique({
    where: { id: actorId },
    select: { role: true, teamId: true },
  });
  if (!actor) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");

  if (!canTransition(loan.status, "return")) {
    throw new ApiError(
      "INVALID_TRANSITION",
      409,
      "Cet emprunt n'est pas validé ou a déjà été retourné.",
    );
  }
  if (actor.role === "TEAM_LEAD" && loan.requester.teamId !== actor.teamId) {
    throw new ApiError("FORBIDDEN", 403, "Cette demande appartient à une autre équipe.");
  }
  return loan;
}

/**
 * LIT-12 : enregistrer un retour. L'état est saisi ; `BROKEN` laisse le
 * matériel hors service, `GOOD` le remet disponible. Le retour n'est possible
 * que pour un emprunt `APPROVED` et un matériel marqué `LOANED` au demandeur.
 */
export async function returnLoan(
  loanId: string,
  returnCondition: ReturnCondition,
  actorId: string,
) {
  return prisma.$transaction(async (tx) => {
    const loan = await loadApprovedLoan(tx, loanId, actorId);

    await tx.$queryRaw`SELECT "id" FROM "Equipment" WHERE "id" = ${loan.equipmentId} FOR UPDATE`;

    const equipment = await tx.equipment.findUnique({
      where: { id: loan.equipmentId },
      select: { status: true, currentUserId: true, isArchived: true, reference: true },
    });
    if (!equipment) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    if (
      equipment.isArchived ||
      equipment.status !== "LOANED" ||
      equipment.currentUserId !== loan.requesterId
    ) {
      throw new ApiError(
        "EQUIPMENT_NOT_LOANED",
        409,
        "Le matériel n'est pas marqué comme emprunté par ce demandeur.",
      );
    }

    const returnedAt = new Date();
    const returned = await tx.loan.update({
      where: { id: loan.id },
      data: { status: "RETURNED", returnedAt, returnCondition },
      select: RETURNED_SELECT,
    });

    await tx.equipment.update({
      where: { id: loan.equipmentId },
      data: {
        status: returnCondition === "GOOD" ? "AVAILABLE" : "BROKEN",
        currentUserId: null,
      },
    });

    await audit(tx, {
      userId: actorId,
      action: "LOAN_RETURN",
      entityType: "Loan",
      entityId: loan.id,
      payload: {
        equipmentId: loan.equipmentId,
        reference: equipment.reference,
        requesterId: loan.requesterId,
        returnCondition,
        previousStatus: equipment.status,
        startDate: loan.startDate.toISOString(),
        endDate: loan.endDate.toISOString(),
      },
    });

    return returned;
  });
}
