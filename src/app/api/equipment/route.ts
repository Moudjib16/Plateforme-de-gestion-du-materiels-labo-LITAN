import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/api";
import { audit } from "@/lib/audit";
import { ApiError, handle } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import {
  createEquipmentSchema,
  listEquipmentQuerySchema,
} from "@/lib/validation/equipment";

export const dynamic = "force-dynamic";

export const GET = handle(async (request: Request) => {
  await requireUser("equipment:read");

  const { searchParams } = new URL(request.url);
  // Un filtre vide (`?categoryId=`) vaut « pas de filtre », pas une valeur invalide.
  const query = listEquipmentQuerySchema.parse(
    Object.fromEntries([...searchParams].filter(([, value]) => value !== "")),
  );

  const where: Prisma.EquipmentWhereInput = { isArchived: false };
  if (query.categoryId) where.categoryId = query.categoryId;
  if (query.status) where.status = query.status;
  if (query.locationId) where.locationId = query.locationId;
  if (query.search) {
    where.OR = [
      { designation: { contains: query.search, mode: "insensitive" } },
      { reference: { contains: query.search, mode: "insensitive" } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.equipment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        id: true,
        reference: true,
        designation: true,
        status: true,
        category: { select: { id: true, name: true } },
        location: { select: { id: true, name: true } },
        currentUser: { select: { id: true, fullName: true } },
      },
    }),
    prisma.equipment.count({ where }),
  ]);

  return Response.json({ items, total, page: query.page, pageSize: query.pageSize });
});

export const POST = handle(async (request: Request) => {
  const session = await requireUser("equipment:write");

  const body = await request.json().catch(() => null);
  if (body === null) throw new ApiError("BAD_REQUEST", 400, "Corps JSON invalide.");
  const input = createEquipmentSchema.parse(body);

  // L'index unique PostgreSQL est sensible à la casse : on vérifie ici la référence
  // insensible à la casse pour tenir la promesse du 409.
  const duplicate = await prisma.equipment.findFirst({
    where: { reference: { equals: input.reference, mode: "insensitive" } },
    select: { id: true },
  });
  if (duplicate) throw duplicateReference();

  try {
    const created = await prisma.$transaction(async (tx) => {
      const equipment = await tx.equipment.create({ data: input });
      await audit(tx, {
        userId: session.user.id,
        action: "EQUIPMENT_CREATE",
        entityType: "Equipment",
        entityId: equipment.id,
        payload: { reference: equipment.reference, designation: equipment.designation },
      });
      return equipment;
    });

    return Response.json(created, {
      status: 201,
      headers: { Location: `/api/equipment/${created.id}` },
    });
  } catch (error) {
    throw mapWriteError(error);
  }
});

function duplicateReference() {
  return new ApiError("DUPLICATE_REFERENCE", 409, "Cette référence existe déjà.");
}

/** P2002 = course sur la contrainte unique, P2003 = catégorie/fournisseur/emplacement inconnu. */
function mapWriteError(error: unknown): unknown {
  const code = (error as { code?: unknown })?.code;
  if (code === "P2002") return duplicateReference();
  if (code === "P2003") {
    return new ApiError(
      "INVALID_REFERENCE",
      422,
      "Catégorie, fournisseur ou emplacement introuvable.",
    );
  }
  return error;
}
