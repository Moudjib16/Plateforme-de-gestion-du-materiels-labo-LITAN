import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères maximum.`)
    .transform((value) => (value === "" ? undefined : value))
    .optional();

const optionalCost = z
  .string()
  .trim()
  .transform((value) => (value === "" ? undefined : Number(value.replace(",", "."))))
  .pipe(
    z
      .number()
      .finite("Coût invalide.")
      .min(0, "Le coût ne peut pas être négatif.")
      .max(99999999, "Coût trop élevé.")
      .optional(),
  );

/** LIT-23 : plan de maintenance préventive périodique. */
export const createPlanSchema = z.object({
  equipmentId: z.cuid("Matériel invalide"),
  intervalMonths: z.coerce
    .number()
    .int("Nombre de mois entier.")
    .min(1, "Au moins 1 mois.")
    .max(60, "60 mois maximum."),
});

/** LIT-23 : réalisation d'un entretien préventif échu. */
export const completePlanSchema = z.object({
  result: z
    .string()
    .trim()
    .min(3, "Indiquez le résultat de l'entretien (3 caractères minimum).")
    .max(1000, "1000 caractères maximum."),
  technician: optionalText(120),
  cost: optionalCost,
});

export type CreatePlanInput = z.infer<typeof createPlanSchema>;
export type CompletePlanInput = z.infer<typeof completePlanSchema>;
