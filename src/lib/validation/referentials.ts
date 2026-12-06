import { z } from "zod";

const nameSchema = z
  .string()
  .trim()
  .min(1, "Champ obligatoire")
  .max(120, "120 caractères maximum");

export const createCategorySchema = z.object({ name: nameSchema });

export const createLocationSchema = z.object({ name: nameSchema });

export const createSupplierSchema = z.object({
  name: nameSchema,
  contact: z.string().trim().max(200, "200 caractères maximum").nullable().optional(),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type CreateLocationInput = z.infer<typeof createLocationSchema>;
export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
