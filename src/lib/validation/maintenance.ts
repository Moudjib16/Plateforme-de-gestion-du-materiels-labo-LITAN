import { z } from "zod";

// Les formulaires envoient des chaînes vides : on les traite comme « non renseigné ».
const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalText = (max: number) =>
  z.preprocess(
    emptyToUndefined,
    z.string().trim().max(max, `${max} caractères maximum`).optional(),
  );

const photoUrl = z.preprocess(
  emptyToUndefined,
  z.url("Adresse d'image invalide.").max(2048, "2048 caractères maximum").optional(),
);

/** LIT-16 : signalement d'une panne par un utilisateur autorisé. */
export const reportFailureSchema = z.object({
  equipmentId: z.string().trim().min(1, "Sélectionnez un matériel."),
  description: z
    .string()
    .trim()
    .min(3, "Au moins 3 caractères.")
    .max(1000, "1000 caractères maximum"),
  photoUrl,
});

/** LIT-17 : clôture d'une intervention par un administrateur. */
export const closeInterventionSchema = z.object({
  result: z.string().trim().min(3, "Au moins 3 caractères.").max(1000, "1000 caractères maximum"),
  technician: optionalText(120),
  cost: z
    .number("Coût invalide.")
    .min(0, "Le coût ne peut pas être négatif.")
    .max(9_999_999, "Coût trop élevé.")
    .optional(),
  restores: z.boolean().default(false),
});

/** LIT-23 : plan de maintenance préventive. */
export const planInputSchema = z.object({
  equipmentId: z.string().trim().min(1, "Sélectionnez un matériel."),
  intervalMonths: z
    .number("Intervalle invalide.")
    .int("Nombre entier attendu.")
    .min(1, "Au moins 1 mois.")
    .max(60, "60 mois maximum."),
});

/** Filtres de la liste des interventions (page/pageSize sont lus par `parsePagination`). */
export const interventionQuerySchema = z.object({
  status: z.enum(["OPEN", "CLOSED"]).optional(),
  equipmentId: z.string().trim().min(1).optional(),
});

export type ReportFailureInput = z.infer<typeof reportFailureSchema>;
export type CloseInterventionInput = z.infer<typeof closeInterventionSchema>;
export type PlanInput = z.infer<typeof planInputSchema>;
export type InterventionQuery = z.infer<typeof interventionQuerySchema>;
