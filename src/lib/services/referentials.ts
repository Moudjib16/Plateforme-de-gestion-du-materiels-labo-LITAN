import { Prisma } from "@prisma/client";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import type { CreateReferentialInput, UpdateReferentialInput } from "@/lib/validation/referential";

/**
 * LIT-06 : catégories, emplacements et fournisseurs. Même forme, trois tables.
 * Comme pour les emprunts, un référentiel n'est jamais effacé sans contrôle :
 * la base refuse la suppression d'une ligne utilisée (`onDelete: Restrict`) et
 * le service traduit ce refus en 409 lisible, plutôt que de compter avant.
 */
export const REFERENTIAL_KINDS = ["category", "location", "supplier"] as const;
export type ReferentialKind = (typeof REFERENTIAL_KINDS)[number];

const LABELS = {
  category: "Catégorie",
  location: "Emplacement",
  supplier: "Fournisseur",
} as const satisfies Record<ReferentialKind, string>;

const IN_USE_CODES = {
  category: "CATEGORY_IN_USE",
  location: "LOCATION_IN_USE",
  supplier: "SUPPLIER_IN_USE",
} as const satisfies Record<ReferentialKind, string>;

const IN_USE_MESSAGES = {
  category: "Cette catégorie est utilisée par du matériel : supprimez-la du catalogue d'abord, ou archivez-la.",
  location: "Cet emplacement est utilisé par du matériel ou des composants : archivez-le au lieu de le supprimer.",
  supplier: "Ce fournisseur est utilisé par du matériel : archivez-le au lieu de le supprimer.",
} as const satisfies Record<ReferentialKind, string>;

export type ReferentialRow = {
  id: string;
  name: string;
  contact: string | null;
  isArchived: boolean;
  usage: number;
};

/** Liste triée par nom, avec le nombre d'objets qui l'utilisent : c'est ce qui rend l'archivage compréhensible. */
export async function listReferentials(kind: ReferentialKind): Promise<ReferentialRow[]> {
  switch (kind) {
    case "category": {
      const rows = await prisma.category.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true, isArchived: true, _count: { select: { equipments: true } } },
      });
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        contact: null,
        isArchived: row.isArchived,
        usage: row._count.equipments,
      }));
    }
    case "location": {
      const rows = await prisma.location.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          isArchived: true,
          _count: { select: { equipments: true, components: true } },
        },
      });
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        contact: null,
        isArchived: row.isArchived,
        usage: row._count.equipments + row._count.components,
      }));
    }
    case "supplier": {
      const rows = await prisma.supplier.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          contact: true,
          isArchived: true,
          _count: { select: { equipments: true } },
        },
      });
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        contact: row.contact,
        isArchived: row.isArchived,
        usage: row._count.equipments,
      }));
    }
  }
}

export async function createReferential(
  kind: ReferentialKind,
  input: CreateReferentialInput,
  actorId: string,
) {
  return prisma.$transaction(async (tx) => {
    const row = await writeByKind(tx, kind, "create", input);
    await audit(tx, {
      userId: actorId,
      action: "REFERENTIAL_CREATE",
      entityType: entityTypeOf(kind),
      entityId: row.id,
      payload: { kind, name: row.name },
    });
    return shape(row);
  }).catch((error: unknown) => {
    throw mapUnique(error, kind, input.name);
  });
}

/**
 * Renommer, changer le contact ou archiver : un PATCH partiel. Archiver sort la
 * ligne des listes du formulaire sans casser l'historique ; c'est le chemin
 * normal quand la suppression est refusée.
 */
export async function updateReferential(
  kind: ReferentialKind,
  id: string,
  input: UpdateReferentialInput,
  actorId: string,
) {
  const action =
    input.isArchived === true
      ? "REFERENTIAL_ARCHIVE"
      : input.isArchived === false
        ? "REFERENTIAL_RESTORE"
        : "REFERENTIAL_UPDATE";

  return prisma.$transaction(async (tx) => {
    const row = await writeByKind(tx, kind, "update", input, id);
    await audit(tx, {
      userId: actorId,
      action,
      entityType: entityTypeOf(kind),
      entityId: id,
      payload: { kind, fields: Object.keys(input) },
    });
    return shape(row);
  }).catch((error: unknown) => {
    throw mapUnique(error, kind, input.name);
  });
}

/**
 * Suppression réservée aux lignes libres. La base tranche (`Restrict`) et
 * l'erreur est traduite : pas de comptage préalable, donc pas de course entre
 * le contrôle et la suppression.
 */
export async function deleteReferential(kind: ReferentialKind, id: string, actorId: string) {
  try {
    await prisma.$transaction(async (tx) => {
      const row = await deleteByKind(tx, kind, id);
      await audit(tx, {
        userId: actorId,
        action: "REFERENTIAL_DELETE",
        entityType: entityTypeOf(kind),
        entityId: id,
        payload: { kind, name: row.name },
      });
    });
  } catch (error) {
    if (isKnown(error, "P2025")) throw new ApiError("NOT_FOUND", 404, `${LABELS[kind]} introuvable.`);
    if (isForeignKeyViolation(error)) {
      throw new ApiError(IN_USE_CODES[kind], 409, IN_USE_MESSAGES[kind]);
    }
    throw error;
  }
}

/** Les trois tables n'ont pas les mêmes colonnes : l'API, elle, renvoie une seule forme. */
function shape(row: { id: string; name: string; isArchived: boolean; contact?: string | null }) {
  return {
    id: row.id,
    name: row.name,
    isArchived: row.isArchived,
    contact: row.contact ?? null,
  };
}

function entityTypeOf(kind: ReferentialKind) {
  return { category: "Category", location: "Location", supplier: "Supplier" }[kind];
}

function isKnown(error: unknown, code: string) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

/**
 * Une suppression bloquée par une clé étrangère remonte parfois en
 * `PrismaClientUnknownRequestError` (code PostgreSQL 23503) selon la version du
 * connecteur : on couvre les deux formes pour garantir le 409 attendu.
 */
function isForeignKeyViolation(error: unknown) {
  if (isKnown(error, "P2003")) return true;
  const candidate = error as { code?: string; message?: string; meta?: { code?: string } };
  return (
    candidate?.code === "P2003" ||
    candidate?.meta?.code === "23503" ||
    (typeof candidate?.message === "string" && /foreign key constraint/i.test(candidate.message))
  );
}

/** Un nom déjà pris renvoie 409 avec le champ fautif, comme pour la référence d'un matériel. */
function mapUnique(error: unknown, kind: ReferentialKind, name?: string) {
  if (isKnown(error, "P2025")) return new ApiError("NOT_FOUND", 404, `${LABELS[kind]} introuvable.`);
  if (isKnown(error, "P2002")) {
    const message = name ? `${LABELS[kind]} « ${name} » existe déjà.` : `${LABELS[kind]} existe déjà.`;
    return new ApiError("CONFLICT", 409, "Ce nom est déjà pris.", [{ field: "name", message }]);
  }
  return error;
}

async function writeByKind(
  tx: Prisma.TransactionClient,
  kind: ReferentialKind,
  action: "create" | "update",
  input?: CreateReferentialInput | UpdateReferentialInput,
  id?: string,
) {
  const name = input?.name;
  switch (kind) {
    case "category":
      if (action === "create") return tx.category.create({ data: { name: name! } });
      return tx.category.update({
        where: { id: id! },
        data: { name, isArchived: (input as UpdateReferentialInput)?.isArchived },
      });
    case "location":
      if (action === "create") return tx.location.create({ data: { name: name! } });
      return tx.location.update({
        where: { id: id! },
        data: { name, isArchived: (input as UpdateReferentialInput)?.isArchived },
      });
    case "supplier":
      if (action === "create")
        return tx.supplier.create({ data: { name: name!, contact: input?.contact } });
      return tx.supplier.update({
        where: { id: id! },
        data: { name, contact: input?.contact, isArchived: (input as UpdateReferentialInput)?.isArchived },
      });
  }
}

async function deleteByKind(tx: Prisma.TransactionClient, kind: ReferentialKind, id: string) {
  switch (kind) {
    case "category":
      return tx.category.delete({ where: { id }, select: { id: true, name: true } });
    case "location":
      return tx.location.delete({ where: { id }, select: { id: true, name: true } });
    case "supplier":
      return tx.supplier.delete({ where: { id }, select: { id: true, name: true } });
  }
}
