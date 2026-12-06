import { z } from "zod";

const componentFields = z.object({
  name: z.string().trim().min(1, "Champ obligatoire").max(255, "255 caractères maximum"),
  type: z.string().trim().min(1, "Champ obligatoire").max(120, "120 caractères maximum"),
  quantity: z.coerce.number().int("Nombre entier attendu").min(0, "La quantité ne peut pas être négative"),
  minThreshold: z.coerce
    .number()
    .int("Nombre entier attendu")
    .min(0, "Le seuil ne peut pas être négatif"),
  locationId: z.cuid("Localisation invalide").nullish(),
});

/** LIT-08 : création d'un composant avec son stock initial. */
export const createComponentSchema = componentFields.extend({
  minThreshold: componentFields.shape.minThreshold.default(0),
});

/** LIT-08 : mise à jour partielle. */
export const updateComponentSchema = componentFields.partial();

/** LIT-09 : entrée ou sortie de stock. Le signe est porté par `type`. */
export const movementInputSchema = z.object({
  type: z.enum(["IN", "OUT"], "Type de mouvement invalide"),
  quantity: z.coerce
    .number()
    .int("Nombre entier attendu")
    .positive("La quantité doit être supérieure à zéro"),
  note: z
    .string()
    .trim()
    .max(500, "500 caractères maximum")
    .optional()
    .transform((value) => value || undefined),
});

export type CreateComponentInput = z.infer<typeof createComponentSchema>;
export type UpdateComponentInput = z.infer<typeof updateComponentSchema>;
export type MovementInput = z.infer<typeof movementInputSchema>;
