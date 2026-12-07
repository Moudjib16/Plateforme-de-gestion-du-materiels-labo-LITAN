import { z } from "zod";

const nameSchema = z
  .string("Champ obligatoire")
  .trim()
  .min(1, "Champ obligatoire")
  .max(120, "120 caractères maximum");

// Un <select> ou un champ laissé vide envoie "" : c'est une absence de valeur.
const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

/** LIT-06 : catégories, emplacements et fournisseurs partagent le même champ « nom ». */
export const createReferentialSchema = z.object({
  name: nameSchema,
  contact: z.preprocess(blankToUndefined, z.string().trim().max(200, "200 caractères maximum").optional()),
});

export const updateReferentialSchema = z.object({
  name: nameSchema.optional(),
  isArchived: z.boolean().optional(),
  contact: z.preprocess(blankToUndefined, z.string().trim().max(200, "200 caractères maximum").optional()),
});

export type CreateReferentialInput = z.infer<typeof createReferentialSchema>;
export type UpdateReferentialInput = z.infer<typeof updateReferentialSchema>;
