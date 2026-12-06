import { z } from "zod";

/** Valeurs de l'enum Prisma `EquipmentStatus` (schema.prisma). */
export const EQUIPMENT_STATUSES = [
  "AVAILABLE",
  "LOANED",
  "ASSIGNED",
  "MAINTENANCE",
  "BROKEN",
  "ARCHIVED",
] as const;

export type EquipmentStatusValue = (typeof EQUIPMENT_STATUSES)[number];

/** Référence normalisée : espaces retirés, majuscules, 1 à 64 caractères. */
export const referenceSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(1, "Champ obligatoire")
  .max(64, "64 caractères maximum");

export const createEquipmentSchema = z.object({
  reference: referenceSchema,
  designation: z
    .string()
    .trim()
    .min(1, "Champ obligatoire")
    .max(255, "255 caractères maximum"),
  categoryId: z.string().trim().min(1, "Champ obligatoire"),
  supplierId: z.string().trim().min(1).nullable().optional(),
  locationId: z.string().trim().min(1).nullable().optional(),
  acquisitionDate: z.coerce.date().nullable().optional(),
  notes: z.string().trim().max(2000, "2 000 caractères maximum").nullable().optional(),
});

/** Mise à jour partielle : chaque champ facultatif, absence = pas de changement. */
export const updateEquipmentSchema = createEquipmentSchema.partial();

/** Affectation à une personne OU à une équipe, jamais les deux. */
export const assignEquipmentSchema = z
  .object({
    userId: z.string().trim().min(1).optional(),
    teamId: z.string().trim().min(1).optional(),
  })
  .refine((data) => Boolean(data.userId) !== Boolean(data.teamId), {
    message: "Choisissez une personne ou une équipe.",
  });

export const listEquipmentQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  categoryId: z.string().trim().min(1).optional(),
  status: z.enum(EQUIPMENT_STATUSES).optional(),
  locationId: z.string().trim().min(1).optional(),
});

export type CreateEquipmentInput = z.infer<typeof createEquipmentSchema>;
export type UpdateEquipmentInput = z.infer<typeof updateEquipmentSchema>;
export type AssignEquipmentInput = z.infer<typeof assignEquipmentSchema>;
export type ListEquipmentQuery = z.infer<typeof listEquipmentQuerySchema>;
