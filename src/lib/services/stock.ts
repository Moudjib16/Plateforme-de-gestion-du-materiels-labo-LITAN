import type { Prisma } from "@prisma/client";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";

/** Seuil d'alerte (LIT-15) : calculé à la lecture, jamais dénormalisé. */
export function isLowStock(quantity: number, minThreshold: number): boolean {
  return quantity <= minThreshold;
}

export type ApplyMovementInput = {
  componentId: string;
  type: "IN" | "OUT";
  quantity: number;
  userId: string;
  note?: string | null;
};

/**
 * Applique une entrée/sortie dans une transaction : verrou sur la ligne du composant,
 * refus d'une sortie supérieure au stock (409), mise à jour, mouvement et journal.
 */
export async function applyMovement(tx: Prisma.TransactionClient, input: ApplyMovementInput) {
  const { componentId, type, quantity, userId, note } = input;

  const rows = await tx.$queryRaw<{ id: string; quantity: number }[]>`
    SELECT id, quantity FROM "Component" WHERE id = ${componentId} FOR UPDATE
  `;
  const component = rows[0];
  if (!component) throw new ApiError("NOT_FOUND", 404, "Composant introuvable.");

  if (type === "OUT" && quantity > component.quantity) {
    throw new ApiError("INSUFFICIENT_STOCK", 409, "Stock insuffisant pour cette sortie.");
  }

  const nextQuantity = type === "IN" ? component.quantity + quantity : component.quantity - quantity;

  const updated = await tx.component.update({
    where: { id: componentId },
    data: { quantity: nextQuantity },
  });

  const movement = await tx.stockMovement.create({
    data: { componentId, type, quantity, userId, note: note ?? null },
  });

  await audit(tx, {
    userId,
    action: type === "IN" ? "STOCK_IN" : "STOCK_OUT",
    entityType: "Component",
    entityId: componentId,
    payload: { type, quantity, resultingQuantity: nextQuantity, note: note ?? null },
  });

  return { component: updated, movement };
}
