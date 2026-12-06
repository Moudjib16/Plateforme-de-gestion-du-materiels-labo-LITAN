import { Prisma } from "@prisma/client";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import type { Pagination } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import type { CreateEquipmentInput } from "@/lib/validation/equipment";

type FieldIssue = { field: string; message: string };

/**
 * LIT-04 : enregistre un matériel et sa trace d'audit dans la même transaction.
 * La référence unique est garantie par l'index de la base, pas par une lecture préalable :
 * deux enregistrements simultanés de la même référence donnent un 201 et un 409.
 */
export async function createEquipment(input: CreateEquipmentInput, actorId: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      await assertReferencesUsable(tx, input);

      const equipment = await tx.equipment.create({
        data: {
          designation: input.designation,
          reference: input.reference,
          categoryId: input.categoryId,
          supplierId: input.supplierId,
          acquisitionDate: input.acquisitionDate ? new Date(input.acquisitionDate) : undefined,
          locationId: input.locationId,
          status: input.status,
          currentUserId: input.currentUserId,
          notes: input.notes,
        },
      });

      await audit(tx, {
        userId: actorId,
        action: "EQUIPMENT_CREATE",
        entityType: "Equipment",
        entityId: equipment.id,
        payload: {
          reference: equipment.reference,
          designation: equipment.designation,
          status: equipment.status,
        },
      });

      return equipment;
    });
  } catch (error) {
    if (isUniqueViolation(error, "reference")) {
      const existing = await prisma.equipment.findUnique({
        where: { reference: input.reference },
        select: { designation: true },
      });
      const message = existing
        ? `Cette référence existe déjà (${existing.designation}).`
        : "Cette référence existe déjà.";
      throw new ApiError("CONFLICT", 409, "Cette référence existe déjà.", [
        { field: "reference", message },
      ]);
    }
    throw error;
  }
}

/** Une liste du formulaire ne propose que des valeurs actives ; on le revérifie ici, dans la transaction. */
async function assertReferencesUsable(tx: Prisma.TransactionClient, input: CreateEquipmentInput) {
  const issues: FieldIssue[] = [];

  const category = await tx.category.findUnique({
    where: { id: input.categoryId },
    select: { isArchived: true },
  });
  if (!category || category.isArchived) {
    issues.push({ field: "categoryId", message: "Catégorie introuvable ou archivée." });
  }

  if (input.supplierId) {
    const supplier = await tx.supplier.findUnique({
      where: { id: input.supplierId },
      select: { isArchived: true },
    });
    if (!supplier || supplier.isArchived) {
      issues.push({ field: "supplierId", message: "Fournisseur introuvable ou archivé." });
    }
  }

  if (input.locationId) {
    const location = await tx.location.findUnique({
      where: { id: input.locationId },
      select: { isArchived: true },
    });
    if (!location || location.isArchived) {
      issues.push({ field: "locationId", message: "Localisation introuvable ou archivée." });
    }
  }

  if (input.currentUserId) {
    const holder = await tx.user.findUnique({
      where: { id: input.currentUserId },
      select: { isActive: true },
    });
    if (!holder || !holder.isActive) {
      issues.push({ field: "currentUserId", message: "Utilisateur introuvable ou désactivé." });
    }
  }

  if (issues.length > 0) {
    throw new ApiError("VALIDATION_ERROR", 422, "Données invalides.", issues);
  }
}

function isUniqueViolation(error: unknown, field: string): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
    return false;
  }
  const target = error.meta?.target;
  return Array.isArray(target) ? target.includes(field) : String(target ?? "").includes(field);
}

/** Catalogue (LIT-04 : le matériel y apparaît aussitôt). Recherche et filtres : LIT-07. */
export async function listCatalogue({ skip, take }: Pagination) {
  const where = { isArchived: false } satisfies Prisma.EquipmentWhereInput;
  const [items, total] = await prisma.$transaction([
    prisma.equipment.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take,
      select: {
        id: true,
        reference: true,
        designation: true,
        status: true,
        category: { select: { name: true } },
        location: { select: { name: true } },
        currentUser: { select: { fullName: true } },
      },
    }),
    prisma.equipment.count({ where }),
  ]);
  return { items, total };
}

/** Valeurs proposées par les listes du formulaire : référentiels actifs et comptes actifs. */
export async function getEquipmentFormOptions() {
  const active = {
    where: { isArchived: false },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  } as const;

  const [categories, suppliers, locations, users] = await Promise.all([
    prisma.category.findMany(active),
    prisma.supplier.findMany(active),
    prisma.location.findMany(active),
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true, username: true },
    }),
  ]);
  return { categories, suppliers, locations, users };
}

export type EquipmentFormOptions = Awaited<ReturnType<typeof getEquipmentFormOptions>>;
