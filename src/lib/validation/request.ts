import { z } from "zod";

export const REQUEST_TYPES = ["NEW_EQUIPMENT", "REPLENISHMENT"] as const;

export const REQUEST_STATUSES = [
  "PENDING",
  "APPROVED",
  "IN_PROGRESS",
  "DELIVERED",
  "REJECTED",
] as const;

/** LIT-18 : déclaration d'un besoin par un utilisateur. */
export const createRequestSchema = z.object({
  type: z.enum(REQUEST_TYPES, { message: "Type de demande invalide" }),
  itemLabel: z
    .string()
    .trim()
    .min(3, "Au moins 3 caractères")
    .max(120, "120 caractères maximum"),
  componentId: z.cuid("Identifiant de composant invalide").optional(),
  justification: z
    .string()
    .trim()
    .min(3, "Au moins 3 caractères")
    .max(2000, "2000 caractères maximum"),
  quantity: z.number().int("Quantité entière attendue").min(1, "Quantité minimale : 1"),
});

/** LIT-19 : changement d'état piloté par un administrateur ou un responsable d'équipe. */
export const transitionRequestSchema = z.object({
  status: z.enum(REQUEST_STATUSES, { message: "Statut de demande invalide" }),
});

export type CreateRequestInput = z.infer<typeof createRequestSchema>;
export type TransitionRequestInput = z.infer<typeof transitionRequestSchema>;
