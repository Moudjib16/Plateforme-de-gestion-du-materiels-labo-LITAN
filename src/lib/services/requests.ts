import type { Prisma, RequestStatus } from "@prisma/client";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { canTransitionRequest, type CreateRequestInput } from "@/lib/validation/request";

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

const STATUS_SET = new Set<string>(["PENDING", "APPROVED", "IN_PROGRESS", "DELIVERED", "REJECTED"]);

/** Relit `statusHistory` (JSON libre en base) sans faire confiance à sa forme. */
export function readRequestHistory(value: Prisma.JsonValue): RequestHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: RequestHistoryEntry[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const entry = raw as { status?: unknown; at?: unknown; byId?: unknown };
    if (
      typeof entry.status === "string" &&
      STATUS_SET.has(entry.status) &&
      typeof entry.at === "string" &&
      !Number.isNaN(Date.parse(entry.at)) &&
      typeof entry.byId === "string"
    ) {
      entries.push({ status: entry.status as RequestStatus, at: entry.at, byId: entry.byId });
    }
  }
  return entries;
}

const ACTIVE_REQUEST_STATUSES: readonly RequestStatus[] = ["PENDING", "APPROVED", "IN_PROGRESS"];

/** Noms des auteurs d'étapes, pour afficher le suivi côté demandeur et responsable. */
export async function listActorNames(ids: string[]) {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return {} as Record<string, string>;
  const users = await prisma.user.findMany({
    where: { id: { in: unique } },
    select: { id: true, fullName: true },
  });
  return Object.fromEntries(users.map((user) => [user.id, user.fullName])) as Record<string, string>;
}

/**
 * LIT-19 : demandes qui peuvent encore avancer, dans le périmètre de l'acteur.
 * Un responsable d'équipe ne voit que les demandes des membres de son équipe ;
 * un administrateur voit tout. Un rôle sans `request:transition` est refusé ici aussi.
 */
export async function listRequestsToAdvance(actorId: string) {
  const actor = await prisma.user.findUnique({
    where: { id: actorId },
    select: { role: true, teamId: true },
  });
  if (!actor) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  if (actor.role !== "ADMIN" && actor.role !== "TEAM_LEAD") {
    throw new ApiError("FORBIDDEN", 403, "Accès refusé.");
  }
  const teamScope =
    actor.role === "TEAM_LEAD" ? { requester: { teamId: actor.teamId ?? "" } } : {};

  return prisma.request.findMany({
    where: { status: { in: [...ACTIVE_REQUEST_STATUSES] }, ...teamScope },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      ...MY_REQUESTS_SELECT,
      requester: { select: { fullName: true } },
    },
  });
}

/**
 * LIT-19 : faire avancer une demande sans sauter d'étape. La ligne est
 * verrouillée (`FOR UPDATE`) : deux responsables qui cliquent en même temps
 * passent l'un après l'autre, le second voit le nouveau statut et reçoit 409.
 * Chaque transition ajoute une entrée datée `{ status, at, byId }` à l'historique.
 */
export async function transitionRequest(
  requestId: string,
  nextStatus: RequestStatus,
  actorId: string,
) {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Request" WHERE "id" = ${requestId} FOR UPDATE
    `;
    if (locked.length === 0) throw new ApiError("NOT_FOUND", 404, "Demande introuvable.");

    const request = await tx.request.findUnique({
      where: { id: requestId },
      select: {
        id: true,
        status: true,
        statusHistory: true,
        type: true,
        itemLabel: true,
        requesterId: true,
        requester: { select: { teamId: true } },
      },
    });
    if (!request) throw new ApiError("NOT_FOUND", 404, "Demande introuvable.");

    const actor = await tx.user.findUnique({
      where: { id: actorId },
      select: { role: true, teamId: true },
    });
    if (!actor) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
    if (actor.role !== "ADMIN" && actor.role !== "TEAM_LEAD") {
      throw new ApiError("FORBIDDEN", 403, "Accès refusé.");
    }
    if (actor.role === "TEAM_LEAD" && (!actor.teamId || request.requester.teamId !== actor.teamId)) {
      throw new ApiError("FORBIDDEN", 403, "Cette demande appartient à une autre équipe.");
    }

    if (!canTransitionRequest(request.status, nextStatus)) {
      throw new ApiError(
        "INVALID_TRANSITION",
        409,
        "Étape impossible : cette demande ne peut pas passer directement à cette étape.",
      );
    }

    const at = new Date();
    const history = [
      ...readRequestHistory(request.statusHistory),
      { status: nextStatus, at: at.toISOString(), byId: actorId },
    ];

    const updated = await tx.request.update({
      where: { id: request.id },
      data: { status: nextStatus, statusHistory: history },
      select: MY_REQUESTS_SELECT,
    });

    await audit(tx, {
      userId: actorId,
      action: "REQUEST_TRANSITION",
      entityType: "Request",
      entityId: request.id,
      payload: {
        from: request.status,
        to: nextStatus,
        type: request.type,
        itemLabel: request.itemLabel,
        requesterId: request.requesterId,
      },
    });

    return updated;
  });
}
