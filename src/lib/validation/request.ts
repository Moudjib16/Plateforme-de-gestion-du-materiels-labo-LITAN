import type { RequestStatus } from "@prisma/client";
import { z } from "zod";

/** Types et états d'une demande interne (docs/DATA-MODEL.md, « Demandes internes »). */
export const REQUEST_TYPES = ["NEW_EQUIPMENT", "REPLENISHMENT"] as const;
export const REQUEST_STATUSES = ["PENDING", "APPROVED", "IN_PROGRESS", "DELIVERED", "REJECTED"] as const;

/**
 * LIT-19 : étapes permises, sans saut possible. On avance d'une étape à la
 * suivante ; seul un refus est possible depuis « en attente ». Une demande
 * livrée ou refusée est terminale.
 */
export const REQUEST_TRANSITIONS = {
  PENDING: ["APPROVED", "REJECTED"],
  APPROVED: ["IN_PROGRESS"],
  IN_PROGRESS: ["DELIVERED"],
  DELIVERED: [],
  REJECTED: [],
} as const satisfies Record<RequestStatus, readonly RequestStatus[]>;

export function canTransitionRequest(from: RequestStatus, to: RequestStatus): boolean {
  return (REQUEST_TRANSITIONS[from] as readonly RequestStatus[]).includes(to);
}

// Un <select> ou un champ laissé vide envoie "" : c'est une absence de valeur.
const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalId = z.preprocess(blankToUndefined, z.cuid("Valeur invalide").optional());

// Le formulaire envoie une chaîne, l'API un nombre : les deux deviennent un entier.
const positiveQuantity = z.preprocess((value) => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? undefined : Number(trimmed);
  }
  return value;
}, z.number("Champ obligatoire").int("Nombre entier").min(1, "La quantité doit être au moins 1").max(100000, "100 000 maximum"));

/**
 * LIT-18 : déclarer un besoin. Type, objet, justification et quantité sont
 * obligatoires. Un réapprovisionnement vise un composant du stock ; un nouveau
 * matériel n'en vise aucun (docs/DATA-MODEL.md).
 */
export const createRequestSchema = z
  .object({
    type: z.enum(REQUEST_TYPES, "Choisissez un type de demande"),
    itemLabel: z
      .string("Champ obligatoire")
      .trim()
      .min(1, "Champ obligatoire")
      .max(200, "200 caractères maximum"),
    componentId: optionalId,
    justification: z
      .string("Champ obligatoire")
      .trim()
      .min(1, "Champ obligatoire")
      .max(2000, "2000 caractères maximum"),
    quantity: positiveQuantity,
  })
  .superRefine((value, ctx) => {
    if (value.type === "REPLENISHMENT" && !value.componentId) {
      ctx.addIssue({
        code: "custom",
        path: ["componentId"],
        message: "Choisissez le composant à réapprovisionner.",
      });
    }
    if (value.type === "NEW_EQUIPMENT" && value.componentId) {
      ctx.addIssue({
        code: "custom",
        path: ["componentId"],
        message: "Un composant concerné ne s'applique qu'à un réapprovisionnement.",
      });
    }
  });

export type CreateRequestInput = z.infer<typeof createRequestSchema>;

/**
 * LIT-19 : une transition vise une étape connue. Le corps ne choisit jamais
 * l'auteur ni l'étape d'origine : c'est le service qui lit le statut courant
 * sous verrou et refuse tout saut (`409 INVALID_TRANSITION`).
 */
export const transitionRequestSchema = z.object({
  status: z.enum(REQUEST_STATUSES, "Choisissez l'étape suivante"),
});

export type TransitionRequestInput = z.infer<typeof transitionRequestSchema>;
