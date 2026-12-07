import { Prisma } from "@prisma/client";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import type { Pagination } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import type { CreateEquipmentInput, UpdateEquipmentInput } from "@/lib/validation/equipment";

type FieldIssue = { field: string; message: string };

/**
 * LIT-04 : enregistre un matériel et sa trace d'audit dans la même transaction.
 * La référence unique est garantie par l'index de la base, pas par une lecture préalable :
 * deux enregistrements simultanés de la même référence donnent un 201 et un 409.
 */
type ReferenceCheck = {
  categoryId: string;
  supplierId?: string | null;
  locationId?: string | null;
  currentUserId?: string | null;
};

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
async function assertReferencesUsable(tx: Prisma.TransactionClient, input: ReferenceCheck) {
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

/** LIT-05 : lecture d'une fiche, y compris archivée — c'est ce qui la garde consultable. */
export async function getEquipment(id: string) {
  const equipment = await prisma.equipment.findUnique({
    where: { id },
    select: {
      id: true,
      reference: true,
      designation: true,
      status: true,
      isArchived: true,
      acquisitionDate: true,
      notes: true,
      createdAt: true,
      updatedAt: true,
      category: { select: { id: true, name: true } },
      supplier: { select: { id: true, name: true, contact: true } },
      location: { select: { id: true, name: true } },
      currentUser: { select: { id: true, fullName: true } },
    },
  });
  if (!equipment) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
  return equipment;
}

/**
 * LIT-05 : corriger une fiche sans la perdre. Un matériel archivé se restaure
 * d'abord (voir `restoreEquipment`) : le modifier en douce changerait un
 * historique que le catalogue ne montre plus.
 */
export async function updateEquipment(id: string, input: UpdateEquipmentInput, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.equipment.findUnique({ where: { id } });
    if (!existing) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    if (existing.isArchived) {
      throw new ApiError("CONFLICT", 409, "Ce matériel est archivé : restaurez-le avant de le modifier.");
    }

    const merged = { ...existing, ...input };
    await assertReferencesUsable(tx, merged);
    assertHolderCoherence(merged);

    const equipment = await tx.equipment.update({
      where: { id },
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
      action: "EQUIPMENT_UPDATE",
      entityType: "Equipment",
      entityId: id,
      payload: { reference: equipment.reference, fields: Object.keys(input) },
    });

    return equipment;
  }).catch((error: unknown) => {
    // Même contrainte que la création : l'index unique tranche, le service traduit.
    if (isUniqueViolation(error, "reference")) {
      throw new ApiError("CONFLICT", 409, "Cette référence existe déjà.", [
        { field: "reference", message: `La référence « ${input.reference} » appartient déjà à un autre matériel.` },
      ]);
    }
    throw error;
  });
}

/**
 * LIT-05 : archiver, jamais effacer. `isArchived` sort la ligne du catalogue,
 * `ARCHIVED` la rend lisible dans les listes qui montrent l'historique, et la
 * trace d'audit la garde. Une seconde demande d'archivage ne crée pas de
 * seconde trace : la suppression est idempotente.
 */
export async function archiveEquipment(id: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.equipment.findUnique({
      where: { id },
      select: { id: true, reference: true, status: true, isArchived: true },
    });
    if (!existing) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    if (existing.isArchived) return existing;

    const equipment = await tx.equipment.update({
      where: { id },
      data: { isArchived: true, status: "ARCHIVED" },
      select: { id: true, reference: true, status: true, isArchived: true },
    });

    await audit(tx, {
      userId: actorId,
      action: "EQUIPMENT_ARCHIVE",
      entityType: "Equipment",
      entityId: id,
      payload: { reference: existing.reference, previousStatus: existing.status },
    });

    return equipment;
  });
}

/** Restaure un matériel archivé : il réapparaît dans le catalogue, à l'état disponible. */
export async function restoreEquipment(id: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.equipment.findUnique({
      where: { id },
      select: { id: true, reference: true, isArchived: true },
    });
    if (!existing) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    if (!existing.isArchived) return existing;

    const equipment = await tx.equipment.update({
      where: { id },
      data: { isArchived: false, status: "AVAILABLE" },
    });

    await audit(tx, {
      userId: actorId,
      action: "EQUIPMENT_RESTORE",
      entityType: "Equipment",
      entityId: id,
      payload: { reference: existing.reference },
    });

    return equipment;
  });
}

type HolderState = {
  status: string;
  currentUserId?: string | null;
};

/** Même règle qu'à la création, vérifiée sur la ligne fusionnée. */
function assertHolderCoherence(row: HolderState) {
  if (row.status === "ASSIGNED" && !row.currentUserId) {
    throw new ApiError("VALIDATION_ERROR", 422, "Données invalides.", [
      { field: "currentUserId", message: "Indiquez à qui le matériel est affecté." },
    ]);
  }
  if (row.currentUserId && row.status !== "ASSIGNED") {
    throw new ApiError("VALIDATION_ERROR", 422, "Données invalides.", [
      { field: "status", message: "Un matériel confié à quelqu'un est à l'état « Affecté »." },
    ]);
  }
}
