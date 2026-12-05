import { z } from "zod";

export const ROLES = ["ADMIN", "TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"] as const;

export const roleSchema = z.enum(ROLES);

export const usernameSchema = z
  .string()
  .trim()
  .min(3, "Au moins 3 caractères")
  .max(32, "32 caractères maximum")
  .regex(/^[a-zA-Z0-9._-]+$/, "Lettres, chiffres, point, tiret et underscore uniquement");

export const passwordSchema = z
  .string()
  .min(8, "Au moins 8 caractères")
  .max(72, "72 caractères maximum");

export const emailSchema = z.email("Adresse email invalide").max(255);

/** LIT-02 : création d'un compte par un administrateur. */
export const createUserSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  fullName: z.string().trim().min(1, "Champ obligatoire").max(120),
  password: passwordSchema,
  role: roleSchema.default("MEMBER"),
});

/** LIT-02 : mise à jour partielle ou désactivation. */
export const updateUserSchema = z.object({
  fullName: z.string().trim().min(1).max(120).optional(),
  email: emailSchema.optional(),
  role: roleSchema.optional(),
  isActive: z.boolean().optional(),
  password: passwordSchema.optional(),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
