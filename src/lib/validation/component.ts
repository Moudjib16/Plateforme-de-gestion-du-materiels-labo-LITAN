import { z } from "zod";

/**
 * LIT-08 : inventaire des composants (nom, type, quantité, emplacement, entrée, sortie).
 * La quantité ne se modifie jamais directement : elle vient d'un mouvement daté
 * (entrée ou sortie), seule façon d'avoir un stock qui s'explique.
 */

// Un <select> ou un champ date laissé vide envoie "" : c'est une absence de valeur.
const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const label = (max: number) =>
  z.string("Champ obligatoire").trim().min(1, "Champ obligatoire").max(max, `${max} caractères maximum`);

const stock = z.coerce
  .number("Nombre attendu")
  .int("Nombre entier attendu")
  .min(0, "Valeur négative refusée")
  .max(100_000, "100 000 maximum");

const optionalId = z.preprocess(blankToUndefined, z.cuid("Valeur invalide").optional());

const optionalNote = z.preprocess(
  blankToUndefined,
  z.string().trim().max(200, "200 caractères maximum").optional(),
);

export const createComponentSchema = z.object({
  name: label(120),
  type: label(60),
  quantity: stock.default(0),
  minThreshold: stock.default(0),
  locationId: optionalId,
  entryDate: z.preprocess(blankToUndefined, z.coerce.date("Date invalide").optional()),
  note: optionalNote,
});

export const updateComponentSchema = z.object({
  name: label(120).optional(),
  type: label(60).optional(),
  minThreshold: stock.optional(),
  locationId: z.preprocess(blankToUndefined, z.cuid("Valeur invalide").nullable().optional()),
  // Présent dans le corps ou non, la quantité ne passe pas par ici : elle se trompe
  // et se corrige par un mouvement, avec sa date et son auteur.
  quantity: z
    .never("La quantité change par une entrée ou une sortie, jamais par une modification.")
    .optional(),
});

/** Pourquoi le mouvement : « emprunter » et « rendre » sont des sorties et des entrées motivées. */
export const MOVEMENT_REASONS = ["LOAN", "RETURN", "DISPOSAL", "RECEIPT", "ADJUSTMENT"] as const;

export const recordMovementSchema = z.object({
  type: z.enum(["IN", "OUT"], "Sens attendu : IN ou OUT."),
  quantity: z.coerce
    .number("Nombre attendu")
    .int("Nombre entier attendu")
    .positive("Quantité supérieure à zéro")
    .max(100_000, "100 000 maximum"),
  reason: z.enum(MOVEMENT_REASONS, "Motif inconnu.").default("ADJUSTMENT"),
  note: optionalNote,
});

export type CreateComponentInput = z.infer<typeof createComponentSchema>;
export type UpdateComponentInput = z.infer<typeof updateComponentSchema>;
export type RecordMovementInput = z.infer<typeof recordMovementSchema>;
export type MovementReason = (typeof MOVEMENT_REASONS)[number];
