import type { Prisma, RequestStatus } from "@prisma/client";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import type { CreateRequestInput } from "@/lib/validation/request";

/**
 * LIT-18 : déclarer un besoin (nouveau matériel ou réapprovisionnement).
 * La demande naît « en attente » et sa création est déjà la première étape
 * datée du suivi (`statusHistory`), pour que le demandeur voie tout l'historique.
 */
export type RequestHistoryEntry = {
  status: RequestStatus;
  at: string;
  byId: string;
};

const REQUEST_SELECT = {
  id: true,
  requesterId: true,
  type: true,
  itemLabel: true,
  componentId: true,
  justification: true,
  quantity: true,
  status: true,
  statusHistory: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.RequestSelect;

/** Les listes affichent aussi le composant visé par un réapprovisionnement. */
const MY_REQUESTS_SELECT = {
  ...REQUEST_SELECT,
  component: { select: { id: true, name: true } },
} as const satisfies Prisma.RequestSelect;

export async function createRequest(input: CreateRequestInput, requesterId: string) {
  return prisma.$transaction(async (tx) => {
    if (input.componentId) {
      const component = await tx.component.findUnique({
        where: { id: input.componentId },
        select: { id: true },
      });
      if (!component) {
        throw new ApiError("VALIDATION_ERROR", 422, "Données invalides.", [
          { field: "componentId", message: "Ce composant n'existe pas." },
        ]);
      }
    }

    const createdAt = new Date();
    const history: RequestHistoryEntry[] = [
      { status: "PENDING", at: createdAt.toISOString(), byId: requesterId },
    ];

    const request = await tx.request.create({
      data: {
        requesterId,
        type: input.type,
        itemLabel: input.itemLabel,
        componentId: input.componentId ?? null,
        justification: input.justification,
        quantity: input.quantity,
        status: "PENDING",
        statusHistory: history,
        createdAt,
      },
      select: MY_REQUESTS_SELECT,
    });

    await audit(tx, {
      userId: requesterId,
      action: "REQUEST_CREATE",
      entityType: "Request",
      entityId: request.id,
      payload: {
        type: request.type,
        itemLabel: request.itemLabel,
        quantity: request.quantity,
        componentId: request.componentId,
      },
    });

    return request;
  });
}

/** LIT-18 : toutes les demandes du demandeur, quel que soit leur état. */
export async function listMyRequests(requesterId: string) {
  return prisma.request.findMany({
    where: { requesterId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: MY_REQUESTS_SELECT,
  });
}

/** Composants proposés par le formulaire pour un réapprovisionnement. */
export async function getRequestFormOptions() {
  const components = await prisma.component.findMany({
    orderBy: [{ name: "asc" }],
    select: { id: true, name: true, type: true, quantity: true },
  });
  return { components };
}
