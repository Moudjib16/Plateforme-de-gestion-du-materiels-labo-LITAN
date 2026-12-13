import { Prisma } from "@prisma/client";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import type {
  CreateComponentInput,
  MovementReason,
  RecordMovementInput,
  UpdateComponentInput,
} from "@/lib/validation/component";

/**
 * LIT-08 / LIT-09 : le stock d'un composant est la somme de son journal.
 * Toute variation passe par `recordMovement`, jamais par un `quantity` écrit à la main :
 * c'est ce qui rend le stock vérifiable après coup.
 */

const SELECT = {
  id: true,
  name: true,
  type: true,
  quantity: true,
  minThreshold: true,
  locationId: true,
  entryDate: true,
  exitDate: true,
  location: { select: { id: true, name: true } },
} satisfies Prisma.ComponentSelect;

const AUDIT_ACTION: Record<MovementReason, string> = {
  LOAN: "COMPONENT_BORROW",
  RETURN: "COMPONENT_RETURN",
  DISPOSAL: "COMPONENT_DISPOSAL",
  RECEIPT: "COMPONENT_RECEIPT",
  ADJUSTMENT: "STOCK_MOVEMENT",
};

export async function listComponents() {
  const rows = await prisma.component.findMany({
    select: { ...SELECT, _count: { select: { movements: true } } },
    orderBy: [{ name: "asc" }],
  });
  return rows.map(({ _count, ...row }) => ({ ...row, movementCount: _count.movements, isLowStock: isLow(row) }));
}

export async function getComponent(id: string) {
  const row = await prisma.component.findUnique({
    where: { id },
    select: {
      ...SELECT,
      movements: {
        select: { id: true, type: true, reason: true, quantity: true, date: true, note: true, user: { select: { fullName: true } } },
        orderBy: { date: "desc" },
        take: 20,
      },
    },
  });
  if (!row) throw new ApiError("NOT_FOUND", 404, "Ce composant n'existe pas.");
  return { ...row, isLowStock: isLow(row) };
}

function isLow(component: { quantity: number; minThreshold: number }) {
  return component.quantity <= component.minThreshold;
}

export async function createComponent(input: CreateComponentInput, actorId: string) {
  return prisma.$transaction(async (tx) => {
    if (input.locationId) await assertLocationUsable(tx, input.locationId);

    const component = await tx.component.create({
      data: {
        name: input.name,
        type: input.type,
        quantity: input.quantity,
        minThreshold: input.minThreshold,
        locationId: input.locationId,
        entryDate: input.entryDate ?? new Date(),
      },
      select: SELECT,
    });

    // « Une entrée crée un mouvement daté » : la quantité initiale est la première entrée.
    if (input.quantity > 0) {
      await tx.stockMovement.create({
        data: {
          componentId: component.id,
          type: "IN",
          reason: "RECEIPT",
          quantity: input.quantity,
          userId: actorId,
          note: input.note,
        },
      });
    }

    await audit(tx, {
      userId: actorId,
      action: "COMPONENT_CREATE",
      entityType: "Component",
      entityId: component.id,
      payload: { name: component.name, type: component.type, quantity: component.quantity },
    });

    return { ...component, isLowStock: isLow(component) };
  });
}

export async function updateComponent(id: string, input: UpdateComponentInput, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.component.findUnique({ where: { id }, select: { id: true, quantity: true } });
    if (!current) throw new ApiError("NOT_FOUND", 404, "Ce composant n'existe pas.");
    if (input.locationId) await assertLocationUsable(tx, input.locationId);

    const component = await tx.component.update({
      where: { id },
      data: {
        name: input.name,
        type: input.type,
        minThreshold: input.minThreshold,
        locationId: input.locationId === undefined ? undefined : input.locationId,
      },
      select: SELECT,
    });

    await audit(tx, {
      userId: actorId,
      action: "COMPONENT_UPDATE",
      entityType: "Component",
      entityId: id,
      payload: { fields: Object.keys(input), quantity: current.quantity },
    });

    return { ...component, isLowStock: isLow(component) };
  });
}

/**
 * Entrée ou sortie : écrit le mouvement et ajuste le stock dans la même transaction.
 * Le décrément est conditionnel (`quantity >= demandé`) : deux sorties simultanées
 * ne peuvent pas descendre sous zéro, même sans verrou explicite.
 */
export async function recordMovement(componentId: string, input: RecordMovementInput, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const exists = await tx.component.findUnique({
      where: { id: componentId },
      select: { id: true, name: true },
    });
    if (!exists) throw new ApiError("NOT_FOUND", 404, "Ce composant n'existe pas.");

    if (input.type === "OUT") {
      const changed = await tx.component.updateMany({
        where: { id: componentId, quantity: { gte: input.quantity } },
        data: { quantity: { decrement: input.quantity } },
      });
      if (changed.count === 0) {
        const available = await tx.component.findUniqueOrThrow({
          where: { id: componentId },
          select: { quantity: true },
        });
        const message = `Stock insuffisant : ${available.quantity} unité(s) de « ${exists.name} » disponible(s), ${input.quantity} demandée(s).`;
        throw new ApiError("INSUFFICIENT_STOCK", 409, message, [{ field: "quantity", message }]);
      }
    } else {
      await tx.component.update({
        where: { id: componentId },
        data: { quantity: { increment: input.quantity } },
      });
    }

    const movement = await tx.stockMovement.create({
      data: {
        componentId,
        type: input.type,
        reason: input.reason,
        quantity: input.quantity,
        userId: actorId,
        note: input.note,
      },
      select: { id: true, type: true, reason: true, quantity: true, date: true, note: true },
    });

    const component = await tx.component.findUniqueOrThrow({ where: { id: componentId }, select: SELECT });

    await audit(tx, {
      userId: actorId,
      action: AUDIT_ACTION[input.reason],
      entityType: "Component",
      entityId: componentId,
      payload: {
        type: input.type,
        reason: input.reason,
        quantity: input.quantity,
        stockBefore: input.type === "OUT" ? component.quantity + input.quantity : component.quantity - input.quantity,
        stockAfter: component.quantity,
        lowStock: isLow(component),
      },
    });

    return { movement, component: { ...component, isLowStock: isLow(component) } };
  });
}

/** Un composant qui a un journal ne se supprime pas : sinon le stock n'a plus d'explication. */
export async function deleteComponent(id: string, actorId: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const removed = await tx.component.delete({ where: { id }, select: { id: true, name: true } });
      await audit(tx, {
        userId: actorId,
        action: "COMPONENT_DELETE",
        entityType: "Component",
        entityId: removed.id,
        payload: { name: removed.name },
      });
      return removed;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") throw new ApiError("NOT_FOUND", 404, "Ce composant n'existe pas.");
      if (error.code === "P2003") {
        throw new ApiError(
          "COMPONENT_IN_USE",
          409,
          "Ce composant a un historique de stock ou des demandes : il ne peut pas être supprimé.",
        );
      }
    }
    throw error;
  }
}

async function assertLocationUsable(tx: Prisma.TransactionClient, locationId: string) {
  const location = await tx.location.findUnique({ where: { id: locationId }, select: { isArchived: true } });
  if (!location) {
    throw new ApiError("VALIDATION_ERROR", 422, "Données invalides.", [
      { field: "locationId", message: "Cet emplacement n'existe pas." },
    ]);
  }
  if (location.isArchived) {
    throw new ApiError("VALIDATION_ERROR", 422, "Données invalides.", [
      { field: "locationId", message: "Cet emplacement est archivé." },
    ]);
  }
}
