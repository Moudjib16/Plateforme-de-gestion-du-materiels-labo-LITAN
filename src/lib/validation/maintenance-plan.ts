import { z } from "zod";

const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

/** LIT-23 : planifier une maintenance préventive tous les N mois (1 à 60). */
export const createMaintenancePlanSchema = z.object({
  equipmentId: z.cuid("Matériel invalide."),
  intervalMonths: z
    .number({ message: "Périodicité invalide." })
    .int("La périodicité doit être un nombre entier de mois.")
    .min(1, "La périodicité est d'au moins 1 mois.")
    .max(60, "La périodicité est de 60 mois maximum."),
  lastDoneAt: z.preprocess(blankToUndefined, z.iso.date("Date invalide.").optional()),
});

/** LIT-23 : désactiver ou réactiver un plan préventif. */
export const updateMaintenancePlanSchema = z.object({
  isActive: z.boolean({ message: "Statut invalide." }),
});

export type CreateMaintenancePlanInput = z.infer<typeof createMaintenancePlanSchema>;
export type UpdateMaintenancePlanInput = z.infer<typeof updateMaintenancePlanSchema>;
