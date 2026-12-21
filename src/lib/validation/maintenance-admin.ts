import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères maximum.`)
    .transform((value) => (value === "" ? undefined : value))
    .optional();

const optionalCost = z.preprocess(
  (value) => {
    if (value === undefined) return undefined;
    if (typeof value === "string") {
      const trimmed = value.trim();
      return trimmed === "" ? undefined : Number(trimmed.replace(",", "."));
    }
    return value;
  },
  z
    .number({ message: "Coût invalide." })
    .finite("Coût invalide.")
    .min(0, "Le coût ne peut pas être négatif.")
    .max(99999999, "Coût trop élevé.")
    .optional(),
);

/** LIT-17 : clôturer une intervention ouverte (résultat obligatoire). */
export const closeInterventionSchema = z.object({
  result: z
    .string()
    .trim()
    .min(3, "Indiquez le résultat de l'intervention (3 caractères minimum).")
    .max(1000, "1000 caractères maximum."),
  technician: optionalText(120),
  cost: optionalCost,
});

/** LIT-17 : enregistrer une intervention déjà réalisée (réparation ou préventive). */
export const recordInterventionSchema = z.object({
  equipmentId: z.cuid("Matériel invalide"),
  type: z.enum(["CORRECTIVE", "PREVENTIVE"], { message: "Type d'intervention invalide." }),
  date: z.iso.date("Date invalide."),
  technician: optionalText(120),
  cost: optionalCost,
  result: z
    .string()
    .trim()
    .min(3, "Indiquez le résultat de l'intervention (3 caractères minimum).")
    .max(1000, "1000 caractères maximum."),
  description: optionalText(1000),
});

export type CloseInterventionInput = z.infer<typeof closeInterventionSchema>;
export type RecordInterventionInput = z.infer<typeof recordInterventionSchema>;
