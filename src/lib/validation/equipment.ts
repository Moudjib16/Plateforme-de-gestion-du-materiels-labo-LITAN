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

/**
 * LIT-05 : mise à jour partielle. Aucune règle croisée ici : la cohérence
 * « affecté ⇔ utilisateur actuel » se juge sur la ligne fusionnée, dans le
 * service, à un seul endroit (CLAUDE.md : une seule source par règle).
 */
export const updateEquipmentSchema = z.object({
  designation: z.string("Champ obligatoire").trim().min(1, "Champ obligatoire").max(255, "255 caractères maximum").optional(),
  reference: z
    .string("Champ obligatoire")
    .trim()
    .min(1, "Champ obligatoire")
    .max(64, "64 caractères maximum")
    .transform((value) => value.toUpperCase())
    .optional(),
  categoryId: z.preprocess(blankToUndefined, z.cuid("Choisissez une catégorie").optional()),
  supplierId: optionalId,
  acquisitionDate: z.preprocess(blankToUndefined, z.iso.date("Date invalide").optional()),
  locationId: optionalId,
  status: z.enum(INITIAL_STATUSES, "Choisissez un état").optional(),
  currentUserId: optionalId,
  notes: z.preprocess(blankToUndefined, z.string().trim().max(2000, "2000 caractères maximum").optional()),
});

export type UpdateEquipmentInput = z.infer<typeof updateEquipmentSchema>;
