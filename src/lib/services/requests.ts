import type { Prisma, RequestStatus } from "@prisma/client";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import type { CreateRequestInput } from "@/lib/validation/request";

/**
 * Seules arêtes admises (docs/DATA-MODEL.md) :
 * PENDING → APPROVED | REJECTED, APPROVED → IN_PROGRESS, IN_PROGRESS → DELIVERED.
 */
const TRANSITIONS: Record<RequestStatus, readonly RequestStatus[]> = {
  PENDING: ["APPROVED", "REJECTED"],
  APPROVED: ["IN_PROGRESS"],
  IN_PROGRESS: ["DELIVERED"],
  DELIVERED: [],
  REJECTED: [],
};

export function canTransitionRequest(from: RequestStatus, to: RequestStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

const REQUEST_INCLUDE = {
  requester: { select: { id: true, fullName: true } },
  component: { select: { id: true, name: true } },
} satisfies Prisma.RequestInclude;

export async function createRequest(
  requesterId: string,
  input: CreateRequestInput,
  ip?: string | null,
) {
  return prisma.$transaction(async (tx) => {
    if (input.componentId) {
      const component = await tx.component.findUnique({
        where: { id: input.componentId },
        select: { id: true },
      });
      if (!component) throw new ApiError("NOT_FOUND", 404, "Composant introuvable.");
    }

    const created = await tx.request.create({
      data: {
        requesterId,
        type: input.type,
        itemLabel: input.itemLabel,
        componentId: input.componentId ?? null,
        justification: input.justification,
        quantity: input.quantity,
        statusHistory: [
          { status: "PENDING", at: new Date().toISOString(), byId: requesterId },
        ],
      },
      include: REQUEST_INCLUDE,
    });

    await audit(tx, {
      userId: requesterId,
      action: "REQUEST_CREATE",
      entityType: "Request",
      entityId: created.id,
      payload: {
        type: created.type,
        itemLabel: created.itemLabel,
        quantity: created.quantity,
      },
      ip,
    });

    return created;
  });
}

export async function transitionRequest(
  id: string,
  actorId: string,
  status: RequestStatus,
  ip?: string | null,
) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.request.findUnique({ where: { id } });
    if (!current) throw new ApiError("NOT_FOUND", 404, "Demande introuvable.");

    if (!canTransitionRequest(current.status, status)) {
      throw new ApiError(
        "INVALID_TRANSITION",
        409,
        "Transition non autorisée depuis le statut actuel.",
      );
    }

    const history = Array.isArray(current.statusHistory) ? current.statusHistory : [];
    const statusHistory = [
      ...history,
      { status, at: new Date().toISOString(), byId: actorId },
    ] as Prisma.InputJsonValue;

    // Garde optimiste : deux transitions concurrentes ne peuvent pas écraser
    // l'historique, la seconde voit count = 0 et repart en 409.
    const updated = await tx.request.updateMany({
      where: { id, status: current.status },
      data: { status, statusHistory },
    });
    if (updated.count === 0) {
      throw new ApiError("CONFLICT", 409, "La demande a changé entre-temps. Rechargez la page.");
    }

    await audit(tx, {
      userId: actorId,
      action: "REQUEST_TRANSITION",
      entityType: "Request",
      entityId: id,
      payload: { from: current.status, to: status },
      ip,
    });

    return tx.request.findUniqueOrThrow({ where: { id }, include: REQUEST_INCLUDE });
  });
}
