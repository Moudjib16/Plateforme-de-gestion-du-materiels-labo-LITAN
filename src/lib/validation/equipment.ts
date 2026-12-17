import { z } from "zod";
import type { EquipmentStatus } from "@prisma/client";

/**
 * États qu'un matériel peut avoir à son enregistrement (LIT-04).
 * « Emprunté » naît d'un emprunt validé (LIT-11) et « Archivé » de LIT-05 : jamais saisis ici.
 */
export const INITIAL_STATUSES = [
  "AVAILABLE",
  "ASSIGNED",
  "MAINTENANCE",
  "BROKEN",
] as const satisfies readonly EquipmentStatus[];

// Un <select> ou un champ date laissé vide envoie "" : c'est une absence de valeur.
const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalId = z.preprocess(blankToUndefined, z.cuid("Valeur invalide").optional());

/**
 * LIT-04 : enregistrement d'un matériel. Les champs suivent l'ordre du cahier des charges (§3.1).
 * Le même schéma valide le formulaire côté client et le corps de `POST /api/equipment`.
 */
export const createEquipmentSchema = z
  .object({
    designation: z
      .string("Champ obligatoire")
      .trim()
      .min(1, "Champ obligatoire")
      .max(255, "255 caractères maximum"),
    // Stockée en majuscules : « osc-001 » et « OSC-001 » désignent le même matériel.
    reference: z
      .string("Champ obligatoire")
      .trim()
      .min(1, "Champ obligatoire")
      .max(64, "64 caractères maximum")
      .transform((value) => value.toUpperCase()),
    categoryId: z.preprocess(blankToUndefined, z.cuid("Choisissez une catégorie")),
    supplierId: optionalId,
    acquisitionDate: z.preprocess(blankToUndefined, z.iso.date("Date invalide").optional()),
    locationId: optionalId,
    status: z.enum(INITIAL_STATUSES, "Choisissez un état"),
    currentUserId: optionalId,
    notes: z.preprocess(
      blankToUndefined,
      z.string().trim().max(2000, "2000 caractères maximum").optional(),
    ),
  })
  // currentUserId n'est renseigné que pour un matériel confié à quelqu'un (docs/DATA-MODEL.md).
  .superRefine((value, ctx) => {
    if (value.status === "ASSIGNED" && !value.currentUserId) {
      ctx.addIssue({
        code: "custom",
        path: ["currentUserId"],
        message: "Indiquez à qui le matériel est affecté.",
      });
    }
    if (value.currentUserId && value.status !== "ASSIGNED") {
      ctx.addIssue({
        code: "custom",
        path: ["status"],
        message: "Un matériel confié à quelqu'un est à l'état « Affecté ».",
      });
    }
  });

export type CreateEquipmentInput = z.infer<typeof createEquipmentSchema>;

const blankToNull = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? null : value;

const nullableId = z.preprocess(
  blankToNull,
  z.union([z.cuid("Valeur invalide"), z.null()]).optional(),
);

const nullableDate = z.preprocess(
  blankToNull,
  z.union([z.iso.date("Date invalide"), z.null()]).optional(),
);

const nullableNotes = z.preprocess(
  blankToNull,
  z.union([z.string().trim().max(2000, "2000 caractères maximum"), z.null()]).optional(),
);

/**
 * LIT-05 : mise à jour partielle. Un champ absent ne change pas ; `null` ou
 * une chaîne vide efface un champ facultatif. La cohérence « Affecté ⇔
 * utilisateur actuel » se juge sur la ligne fusionnée, dans le service.
 */
export const updateEquipmentSchema = z.object({
  designation: z
    .string("Champ obligatoire")
    .trim()
    .min(1, "Champ obligatoire")
    .max(255, "255 caractères maximum")
    .optional(),
  reference: z
    .string("Champ obligatoire")
    .trim()
    .min(1, "Champ obligatoire")
    .max(64, "64 caractères maximum")
    .transform((value) => value.toUpperCase())
    .optional(),
  categoryId: z.cuid("Choisissez une catégorie").optional(),
  supplierId: nullableId,
  acquisitionDate: nullableDate,
  locationId: nullableId,
  status: z.enum(INITIAL_STATUSES, "Choisissez un état").optional(),
  currentUserId: nullableId,
  notes: nullableNotes,
});

export type UpdateEquipmentInput = z.infer<typeof updateEquipmentSchema>;

/** États qu'on peut filtrer dans le catalogue : un matériel archivé n'y figure pas. */
export const CATALOGUE_STATUSES = [
  "AVAILABLE",
  "LOANED",
  "ASSIGNED",
  "MAINTENANCE",
  "BROKEN",
] as const satisfies readonly EquipmentStatus[];

/**
 * LIT-07 : recherche et filtres du catalogue (docs/API-CONVENTIONS.md, « Listes »).
 * Lus depuis l'URL : un paramètre vide vaut « pas de filtre ». Les filtres se cumulent.
 */
export const equipmentFiltersSchema = z.object({
  search: z.preprocess(
    blankToUndefined,
    z.string().trim().max(100, "100 caractères maximum").optional(),
  ),
  categoryId: optionalId,
  locationId: optionalId,
  status: z.preprocess(blankToUndefined, z.enum(CATALOGUE_STATUSES, "État invalide").optional()),
  // Case « Disponibles uniquement » : présente dans l'URL seulement quand elle est cochée.
  available: z.preprocess(blankToUndefined, z.stringbool().optional()),
});

export type EquipmentFilters = z.infer<typeof equipmentFiltersSchema>;

/**
 * LIT-14 : affectation durable à un membre ou à une équipe (ou retrait via deux `null`).
 * Un seul destinataire est autorisé à la fois.
 */
export const assignEquipmentSchema = z
  .object({
    userId: nullableId,
    teamId: nullableId,
  })
  .superRefine((value, ctx) => {
    const hasUser = typeof value.userId === "string";
    const hasTeam = typeof value.teamId === "string";
    const isUnassign = value.userId === null && value.teamId === null;

    if (hasUser && hasTeam) {
      ctx.addIssue({
        code: "custom",
        path: ["teamId"],
        message: "Choisissez un membre ou une équipe, pas les deux.",
      });
    } else if (!hasUser && !hasTeam && !isUnassign) {
      ctx.addIssue({
        code: "custom",
        path: ["userId"],
        message: "Choisissez un membre ou une équipe.",
      });
    }
  });

export type AssignEquipmentInput = z.infer<typeof assignEquipmentSchema>;
