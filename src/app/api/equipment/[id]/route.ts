import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/api";
import { audit } from "@/lib/audit";
import { ApiError, handle } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { updateEquipmentSchema } from "@/lib/validation/equipment";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const DETAIL_SELECT = {
  id: true,
  reference: true,
  designation: true,
  categoryId: true,
  supplierId: true,
  locationId: true,
  acquisitionDate: true,
  status: true,
  notes: true,
  isArchived: true,
  currentUserId: true,
  assignedTeamId: true,
  category: { select: { id: true, name: true } },
  supplier: { select: { id: true, name: true, contact: true } },
  location: { select: { id: true, name: true } },
  currentUser: { select: { id: true, fullName: true } },
  assignedTeam: { select: { id: true, name: true } },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.EquipmentSelect;

export const GET = handle(async (_request: Request, context: Context) => {
  await requireUser("equipment:read");

  const { id } = await context.params;
  const equipment = await prisma.equipment.findUnique({ where: { id }, select: DETAIL_SELECT });
  if (!equipment) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");

  return Response.json(equipment);
});

export const PATCH = handle(async (request: Request, context: Context) => {
  const session = await requireUser("equipment:write");

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  if (body === null) throw new ApiError("BAD_REQUEST", 400, "Corps JSON invalide.");
  const input = updateEquipmentSchema.parse(body);

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.equipment.findUnique({ where: { id }, select: { id: true } });
      if (!existing) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");

      if (input.reference) {
        const duplicate = await tx.equipment.findFirst({
          where: {
            reference: { equals: input.reference, mode: "insensitive" },
            NOT: { id },
          },
          select: { id: true },
        });
        if (duplicate) {
          throw new ApiError("DUPLICATE_REFERENCE", 409, "Cette référence existe déjà.");
        }
      }

      const equipment = await tx.equipment.update({
        where: { id },
        data: input,
        select: DETAIL_SELECT,
      });

      await audit(tx, {
        userId: session.user.id,
        action: "EQUIPMENT_UPDATE",
        entityType: "Equipment",
        entityId: id,
        payload: { changes: Object.keys(input) },
      });

      return equipment;
    });

    return Response.json(updated);
  } catch (error) {
    throw mapWriteError(error);
  }
});

/** Archivage (suppression logique) : le matériel quitte le catalogue mais reste dans l'historique. */
export const DELETE = handle(async (_request: Request, context: Context) => {
  const session = await requireUser("equipment:write");

  const { id } = await context.params;

  await prisma.$transaction(async (tx) => {
    const existing = await tx.equipment.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
    if (!existing) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    if (existing.status === "LOANED") {
      throw new ApiError(
        "EQUIPMENT_LOANED",
        409,
        "Ce matériel est emprunté : attendez son retour avant de l'archiver.",
      );
    }

    await tx.equipment.update({
      where: { id },
      data: { isArchived: true, status: "ARCHIVED" },
    });
    await audit(tx, {
      userId: session.user.id,
      action: "EQUIPMENT_ARCHIVE",
      entityType: "Equipment",
      entityId: id,
      payload: { previousStatus: existing.status },
    });
  });

  return new Response(null, { status: 204 });
});

/** P2002 = course sur la contrainte unique, P2003 = catégorie/fournisseur/emplacement inconnu. */
function mapWriteError(error: unknown): unknown {
  const code = (error as { code?: unknown })?.code;
  if (code === "P2002") {
    return new ApiError("DUPLICATE_REFERENCE", 409, "Cette référence existe déjà.");
  }
  if (code === "P2003") {
    return new ApiError(
      "INVALID_REFERENCE",
      422,
      "Catégorie, fournisseur ou emplacement introuvable.",
    );
  }
  return error;
}
