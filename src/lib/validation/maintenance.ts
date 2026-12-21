import { z } from "zod";

/**
 * LIT-16 : signaler une panne. La description est obligatoire ; la photo
 * (URL http/https ou chemin interne `/…`) reste facultative.
 */
export const reportFailureSchema = z.object({
  equipmentId: z.cuid("Matériel invalide"),
  description: z
    .string()
    .trim()
    .min(3, "Décrivez la panne en quelques mots (3 caractères minimum).")
    .max(1000, "1000 caractères maximum."),
  photoUrl: z
    .string()
    .trim()
    .max(500, "500 caractères maximum.")
    .refine(
      (value) => value === "" || /^https?:\/\//i.test(value) || value.startsWith("/"),
      "Lien d'image invalide (http(s)://… ou /chemin).",
    )
    .transform((value) => (value === "" ? undefined : value))
    .optional(),
});

export type ReportFailureInput = z.infer<typeof reportFailureSchema>;
