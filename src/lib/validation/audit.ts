import { z } from "zod";

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

/** LIT-21 : filtres du journal (utilisateur, action, période). */
export const auditQuerySchema = z
  .object({
    userId: z.preprocess(emptyToUndefined, z.cuid("Utilisateur invalide.").optional()),
    action: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .max(64, "Action invalide.")
        .regex(/^[A-Z0-9_]+$/, "Action invalide.")
        .optional(),
    ),
    from: z.preprocess(emptyToUndefined, z.iso.date("Date de début invalide.").optional()),
    to: z.preprocess(emptyToUndefined, z.iso.date("Date de fin invalide.").optional()),
    page: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).optional()),
    pageSize: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(100).optional()),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: "La date de début doit précéder ou égaler la date de fin.",
    path: ["from"],
  });

export type AuditQuery = z.infer<typeof auditQuerySchema>;
