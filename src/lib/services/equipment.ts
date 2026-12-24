import { Prisma, type EquipmentStatus } from "@prisma/client";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import type { Pagination } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import {
  INITIAL_STATUSES,
  type AssignEquipmentInput,
  type CreateEquipmentInput,
  type EquipmentFilters,
  type UpdateEquipmentInput,
} from "@/lib/validation/equipment";

type FieldIssue = { field: string; message: string };

type ReferenceCheck = {
  categoryId?: string | null;
  supplierId?: string | null;
  locationId?: string | null;
  currentUserId?: string | null;
};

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
async function assertReferencesUsable(tx: Prisma.TransactionClient, input: ReferenceCheck) {
  const issues: FieldIssue[] = [];

  // En modification, seuls les champs présents dans le corps sont revérifiés :
  // une catégorie archivée ailleurs ne doit pas bloquer une modification de notes.
  if (input.categoryId !== undefined) {
    if (!input.categoryId) {
      issues.push({ field: "categoryId", message: "Choisissez une catégorie." });
    } else {
      const category = await tx.category.findUnique({
        where: { id: input.categoryId },
        select: { isArchived: true },
      });
      if (!category || category.isArchived) {
        issues.push({ field: "categoryId", message: "Catégorie introuvable ou archivée." });
      }
    }
  }

  if (input.supplierId !== undefined && input.supplierId !== null) {
    const supplier = await tx.supplier.findUnique({
      where: { id: input.supplierId },
      select: { isArchived: true },
    });
    if (!supplier || supplier.isArchived) {
      issues.push({ field: "supplierId", message: "Fournisseur introuvable ou archivé." });
    }
  }

  if (input.locationId !== undefined && input.locationId !== null) {
    const location = await tx.location.findUnique({
      where: { id: input.locationId },
      select: { isArchived: true },
    });
    if (!location || location.isArchived) {
      issues.push({ field: "locationId", message: "Localisation introuvable ou archivée." });
    }
  }

  if (input.currentUserId !== undefined && input.currentUserId !== null) {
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

/** Condition Prisma partagée entre le catalogue (LIT-07) et l'export filtré (LIT-24). */
export function buildCatalogueWhere(filters: EquipmentFilters = {}): Prisma.EquipmentWhereInput {
  return {
    isArchived: false,
    categoryId: filters.categoryId,
    locationId: filters.locationId,
    // « Disponibles uniquement » et un autre état choisi ne renvoient rien : c'est voulu.
    AND: [
      filters.status ? { status: filters.status } : {},
      filters.available ? { status: "AVAILABLE" } : {},
    ],
    ...(filters.search
      ? {
          OR: [
            { designation: { contains: filters.search, mode: "insensitive" } },
            { reference: { contains: filters.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
}

/**
 * Catalogue (LIT-04 : le matériel y apparaît aussitôt). LIT-07 : la recherche porte
 * sur la désignation et la référence, sans tenir compte de la casse ; les filtres se cumulent.
 */
export async function listCatalogue({ skip, take }: Pagination, filters: EquipmentFilters = {}) {
  const where = buildCatalogueWhere(filters);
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
        assignedTeam: { select: { name: true } },
      },
    }),
    prisma.equipment.count({ where }),
  ]);
  return { items, total };
}

/** LIT-24 : export complet du catalogue selon les filtres actifs, sans troncature de pagination. */
export function listCatalogueForExport(filters: EquipmentFilters = {}) {
  return prisma.equipment.findMany({
    where: buildCatalogueWhere(filters),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      reference: true,
      designation: true,
      status: true,
      acquisitionDate: true,
      category: { select: { name: true } },
      supplier: { select: { name: true } },
      location: { select: { name: true } },
      currentUser: { select: { fullName: true } },
      assignedTeam: { select: { name: true } },
    },
  });
}

/** Valeurs proposées par les listes du formulaire : référentiels actifs et comptes actifs. */
export async function getEquipmentFormOptions() {
  const active = {
    where: { isArchived: false },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  } as const;

  const [categories, suppliers, locations, users, teams] = await Promise.all([
    prisma.category.findMany(active),
    prisma.supplier.findMany(active),
    prisma.location.findMany(active),
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true, username: true },
    }),
    prisma.team.findMany(active),
  ]);
  return { categories, suppliers, locations, users, teams };
}

export type EquipmentFormOptions = Awaited<ReturnType<typeof getEquipmentFormOptions>>;

/** Forme commune des réponses de détail : GET, PATCH et restore renvoient la même. */
const DETAIL_SELECT = {
  id: true,
  reference: true,
  designation: true,
  status: true,
  isArchived: true,
  acquisitionDate: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  categoryId: true,
  supplierId: true,
  locationId: true,
  currentUserId: true,
  assignedTeamId: true,
  category: { select: { id: true, name: true } },
  supplier: { select: { id: true, name: true } },
  location: { select: { id: true, name: true } },
  currentUser: { select: { id: true, fullName: true } },
  assignedTeam: { select: { id: true, name: true } },
} as const;

/** LIT-05 : lecture d'une fiche, y compris archivée — c'est ce qui la garde consultable. */
export async function getEquipment(id: string) {
  const equipment = await prisma.equipment.findUnique({ where: { id }, select: DETAIL_SELECT });
  if (!equipment) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
  return equipment;
}

/**
 * LIT-05 : corriger une fiche sans la perdre. Un matériel archivé se restaure
 * d'abord : le modifier en douce changerait un historique que le catalogue ne
 * montre plus. Un champ absent ne change pas ; `null` efface un champ facultatif.
 */
export async function updateEquipment(id: string, input: UpdateEquipmentInput, actorId: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.equipment.findUnique({ where: { id } });
      if (!existing) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
      if (existing.isArchived) {
        throw new ApiError("CONFLICT", 409, "Ce matériel est archivé : restaurez-le avant de le modifier.");
      }

      // Un statut fourni ne doit pas sortir le matériel d'un emprunt en cours.
      if (input.status !== undefined) {
        await assertNotOnLoan(tx, id, existing.status);
      }

      // Seuls les champs modifiés sont revérifiés : une catégorie archivée
      // ailleurs ne doit pas bloquer une modification de notes.
      await assertReferencesUsable(tx, input);
      const merged: HolderState = {
        status: existing.status,
        currentUserId: existing.currentUserId,
        assignedTeamId: existing.assignedTeamId,
      };
      for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) (merged as Record<string, unknown>)[key] = value;
      }
      const clearsTeam =
        (input.status !== undefined && input.status !== "ASSIGNED") ||
        typeof input.currentUserId === "string";
      if (clearsTeam) {
        merged.assignedTeamId = null;
      }
      assertHolderCoherence(merged);

      const data: Prisma.EquipmentUncheckedUpdateInput = {
        ...(input.designation !== undefined ? { designation: input.designation } : {}),
        ...(input.reference !== undefined ? { reference: input.reference } : {}),
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.supplierId !== undefined ? { supplierId: input.supplierId } : {}),
        ...(input.acquisitionDate !== undefined
          ? { acquisitionDate: input.acquisitionDate ? new Date(input.acquisitionDate) : null }
          : {}),
        ...(input.locationId !== undefined ? { locationId: input.locationId } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.currentUserId !== undefined ? { currentUserId: input.currentUserId } : {}),
        ...(clearsTeam ? { assignedTeamId: null } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      };

      const equipment = await tx.equipment.update({ where: { id }, data });
      const changedFields = Object.keys(input).filter(
        (key) => input[key as keyof UpdateEquipmentInput] !== undefined,
      );
      const before = Object.fromEntries(
        changedFields.map((key) => [key, auditValue(existing[key as keyof typeof existing])]),
      );
      const after = Object.fromEntries(
        changedFields.map((key) => [key, auditValue(input[key as keyof UpdateEquipmentInput])]),
      );

      await audit(tx, {
        userId: actorId,
        action: "EQUIPMENT_UPDATE",
        entityType: "Equipment",
        entityId: id,
        payload: { reference: equipment.reference, fields: changedFields, before, after },
      });

      const detailed = await tx.equipment.findUnique({ where: { id }, select: DETAIL_SELECT });
      if (!detailed) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
      return detailed;
    });
  } catch (error) {
    if (isUniqueViolation(error, "reference")) {
      throw new ApiError("CONFLICT", 409, "Cette référence existe déjà.", [
        {
          field: "reference",
          message: input.reference
            ? `La référence « ${input.reference} » appartient déjà à un autre matériel.`
            : "Cette référence existe déjà.",
        },
      ]);
    }
    throw error;
  }
}

/**
 * LIT-05 : archiver, jamais effacer. `isArchived` sort la ligne du catalogue,
 * `ARCHIVED` la rend lisible dans les listes qui montrent l'historique, et la
 * trace d'audit la garde. Un emprunt en attente ou validé bloque l'archivage.
 */
export async function archiveEquipment(id: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.equipment.findUnique({ where: { id }, select: DETAIL_SELECT });
    if (!existing) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    if (existing.isArchived) return existing;

    await assertNotOnLoan(tx, id, existing.status);

    const equipment = await tx.equipment.update({
      where: { id },
      data: { isArchived: true, status: "ARCHIVED" },
      select: DETAIL_SELECT,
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

/** LIT-05 : restaurer remet le matériel dans le catalogue, avec son état précédent. */
export async function restoreEquipment(id: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.equipment.findUnique({ where: { id }, select: DETAIL_SELECT });
    if (!existing) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    if (!existing.isArchived) return existing;

    const lastArchive = await tx.auditLog.findFirst({
      where: { entityId: id, action: "EQUIPMENT_ARCHIVE" },
      orderBy: { createdAt: "desc" },
      select: { payload: true },
    });
    const archivedStatus = readPreviousStatus(lastArchive?.payload);
    // Un matériel affecté dont le détenteur (membre ou équipe) a disparu ne peut pas revenir « Affecté ».
    const previousStatus =
      archivedStatus === "ASSIGNED" && !existing.currentUserId && !existing.assignedTeamId
        ? "AVAILABLE"
        : archivedStatus;

    const equipment = await tx.equipment.update({
      where: { id },
      data: { isArchived: false, status: previousStatus },
      select: DETAIL_SELECT,
    });

    await audit(tx, {
      userId: actorId,
      action: "EQUIPMENT_RESTORE",
      entityType: "Equipment",
      entityId: id,
      payload: { reference: existing.reference, restoredStatus: previousStatus },
    });

    return equipment;
  });
}

/** Un emprunt en attente/validé (ou l'état LOANED) interdit tout changement de statut. */
async function assertNotOnLoan(tx: Prisma.TransactionClient, id: string, status: string) {
  const activeLoan = await tx.loan.findFirst({
    where: { equipmentId: id, status: { in: ["PENDING", "APPROVED"] } },
    select: { id: true },
  });
  if (activeLoan || status === "LOANED") {
    throw new ApiError(
      "EQUIPMENT_ON_LOAN",
      409,
      "Ce matériel est engagé dans un emprunt en attente ou validé : terminez l'emprunt avant de changer son statut ou de l'archiver.",
    );
  }
}

type HolderState = {
  status: string;
  currentUserId?: string | null;
  assignedTeamId?: string | null;
};

/** Même règle qu'à la création, vérifiée sur la ligne fusionnée. */
function assertHolderCoherence(row: HolderState) {
  if (row.currentUserId && row.assignedTeamId) {
    throw new ApiError("VALIDATION_ERROR", 422, "Données invalides.", [
      {
        field: "currentUserId",
        message: "Un matériel ne peut pas être affecté à la fois à un membre et à une équipe.",
      },
    ]);
  }
  if (row.status === "ASSIGNED" && !row.currentUserId && !row.assignedTeamId) {
    throw new ApiError("VALIDATION_ERROR", 422, "Données invalides.", [
      { field: "currentUserId", message: "Indiquez à qui le matériel est affecté." },
    ]);
  }
  if ((row.currentUserId || row.assignedTeamId) && row.status !== "ASSIGNED" && row.status !== "LOANED") {
    throw new ApiError("VALIDATION_ERROR", 422, "Données invalides.", [
      { field: "status", message: "Un matériel confié à quelqu'un est à l'état « Affecté »." },
    ]);
  }
}

/**
 * LIT-14 : affectation durable à un membre ou à une équipe (ou retrait).
 * Un matériel affecté passe à l'état `ASSIGNED`, entre dans l'historique et
 * ne peut plus être demandé à l'emprunt (`isLoanable`).
 */
export async function assignEquipment(
  id: string,
  input: AssignEquipmentInput,
  actorId: string,
) {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Equipment" WHERE "id" = ${id} FOR UPDATE
    `;
    if (locked.length === 0) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");

    const existing = await tx.equipment.findUnique({ where: { id }, select: DETAIL_SELECT });
    if (!existing) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    if (existing.isArchived) {
      throw new ApiError(
        "CONFLICT",
        409,
        "Ce matériel est archivé : restaurez-le avant de modifier son affectation.",
      );
    }

    await assertNotOnLoan(tx, id, existing.status);

    if (input.userId === null && input.teamId === null) {
      if (existing.status !== "ASSIGNED") {
        throw new ApiError("INVALID_TRANSITION", 409, "Ce matériel n'est pas actuellement affecté.");
      }

      const updated = await tx.equipment.update({
        where: { id },
        data: { status: "AVAILABLE", currentUserId: null, assignedTeamId: null },
        select: DETAIL_SELECT,
      });

      await audit(tx, {
        userId: actorId,
        action: "EQUIPMENT_UNASSIGN",
        entityType: "Equipment",
        entityId: id,
        payload: {
          reference: existing.reference,
          previousStatus: existing.status,
          previousUserId: existing.currentUserId,
          previousUserName: existing.currentUser?.fullName ?? null,
          previousTeamId: existing.assignedTeamId,
          previousTeamName: existing.assignedTeam?.name ?? null,
        },
      });

      return updated;
    }

    if (existing.status !== "AVAILABLE" && existing.status !== "ASSIGNED") {
      throw new ApiError(
        "EQUIPMENT_NOT_ASSIGNABLE",
        409,
        "Un matériel en panne ou en maintenance ne peut pas être affecté.",
      );
    }

    if (typeof input.userId === "string") {
      const user = await tx.user.findUnique({
        where: { id: input.userId },
        select: { id: true, fullName: true, isActive: true },
      });
      if (!user || !user.isActive) {
        throw new ApiError("VALIDATION_ERROR", 422, "Données invalides.", [
          { field: "userId", message: "Utilisateur introuvable ou désactivé." },
        ]);
      }

      if (
        existing.status === "ASSIGNED" &&
        existing.currentUserId === user.id &&
        existing.assignedTeamId === null
      ) {
        return existing;
      }

      const updated = await tx.equipment.update({
        where: { id },
        data: { status: "ASSIGNED", currentUserId: user.id, assignedTeamId: null },
        select: DETAIL_SELECT,
      });

      await audit(tx, {
        userId: actorId,
        action: "EQUIPMENT_ASSIGN",
        entityType: "Equipment",
        entityId: id,
        payload: {
          reference: existing.reference,
          targetType: "user",
          assignedUserId: user.id,
          assignedUserName: user.fullName,
          assignedTeamId: null,
          assignedTeamName: null,
          previousStatus: existing.status,
          previousUserId: existing.currentUserId,
          previousTeamId: existing.assignedTeamId,
        },
      });

      return updated;
    }

    const team = await tx.team.findUnique({
      where: { id: input.teamId! },
      select: { id: true, name: true, isArchived: true },
    });
    if (!team || team.isArchived) {
      throw new ApiError("VALIDATION_ERROR", 422, "Données invalides.", [
        { field: "teamId", message: "Équipe introuvable ou archivée." },
      ]);
    }

    if (
      existing.status === "ASSIGNED" &&
      existing.assignedTeamId === team.id &&
      existing.currentUserId === null
    ) {
      return existing;
    }

    const updated = await tx.equipment.update({
      where: { id },
      data: { status: "ASSIGNED", currentUserId: null, assignedTeamId: team.id },
      select: DETAIL_SELECT,
    });

    await audit(tx, {
      userId: actorId,
      action: "EQUIPMENT_ASSIGN",
      entityType: "Equipment",
      entityId: id,
      payload: {
        reference: existing.reference,
        targetType: "team",
        assignedUserId: null,
        assignedUserName: null,
        assignedTeamId: team.id,
        assignedTeamName: team.name,
        previousStatus: existing.status,
        previousUserId: existing.currentUserId,
        previousTeamId: existing.assignedTeamId,
      },
    });

    return updated;
  });
}

function auditValue(value: unknown): Prisma.InputJsonValue | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  return String(value);
}

function readPreviousStatus(payload: Prisma.JsonValue | null | undefined): EquipmentStatus {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return "AVAILABLE";
  const value = (payload as { previousStatus?: unknown }).previousStatus;
  return typeof value === "string" && (INITIAL_STATUSES as readonly string[]).includes(value)
    ? (value as EquipmentStatus)
    : "AVAILABLE";
}
