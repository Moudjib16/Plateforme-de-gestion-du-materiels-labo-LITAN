import { z } from "zod";

export const LOAN_STATUSES = ["PENDING", "APPROVED", "REJECTED", "RETURNED", "CANCELLED"] as const;

export const RETURN_CONDITIONS = ["GOOD", "BROKEN"] as const;

export const loanStatusSchema = z.enum(LOAN_STATUSES, { message: "Statut d'emprunt invalide" });

/** LIT-10 : demande d'emprunt d'un matériel sur une période. */
export const createLoanSchema = z
  .object({
    equipmentId: z.cuid("Identifiant de matériel invalide"),
    startDate: z.iso
      .datetime({ message: "Date de début ISO 8601 attendue." })
      .transform((value) => new Date(value)),
    endDate: z.iso
      .datetime({ message: "Date de fin ISO 8601 attendue." })
      .transform((value) => new Date(value)),
  })
  .refine((value) => value.endDate > value.startDate, {
    message: "La date de fin doit être postérieure à la date de début.",
    path: ["endDate"],
  });

/** LIT-11 : refus d'une demande, motif obligatoire et visible par le demandeur. */
export const rejectLoanSchema = z.object({
  reason: z.string().trim().min(3, "Motif trop court (3 caractères minimum).").max(500, "500 caractères maximum"),
});

/** LIT-12 : retour avec l'état constaté, qui décide de la remise à disposition. */
export const returnLoanSchema = z.object({
  returnCondition: z.enum(RETURN_CONDITIONS, { message: "État de retour invalide" }),
});

/** Filtres de la file d'emprunts (docs/API-CONVENTIONS.md). */
export const listLoansQuerySchema = z.object({
  status: loanStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateLoanInput = z.infer<typeof createLoanSchema>;
export type RejectLoanInput = z.infer<typeof rejectLoanSchema>;
export type ReturnLoanInput = z.infer<typeof returnLoanSchema>;
export type ListLoansQuery = z.infer<typeof listLoansQuerySchema>;
