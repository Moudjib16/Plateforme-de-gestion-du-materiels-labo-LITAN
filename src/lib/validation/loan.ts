import { z } from "zod";

/**
 * LIT-10 : une demande d'emprunt porte sur un matériel et une période exprimée
 * en jours (`YYYY-MM-DD`). Les bornes sont incluses : du 10 au 12 occupe le 10,
 * le 11 et le 12 (docs/DATA-MODEL.md, `[startDate, endDate]`).
 */
export const createLoanSchema = z
  .object({
    equipmentId: z.cuid("Matériel invalide"),
    startDate: z.iso.date("Date de début invalide"),
    endDate: z.iso.date("Date de fin invalide"),
  })
  .superRefine((value, ctx) => {
    // Comparaison lexicographique sûre : les deux valeurs sont des dates ISO.
    if (value.endDate < value.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "La date de fin doit être postérieure ou égale à la date de début.",
      });
    }
  });

export type CreateLoanInput = z.infer<typeof createLoanSchema>;
