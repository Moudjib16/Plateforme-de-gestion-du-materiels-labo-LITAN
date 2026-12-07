import { z } from "zod";

export const ROLES = ["ADMIN", "TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"] as const;

export const roleSchema = z.enum(ROLES);

// Identifiant enregistré en minuscules : « K.Mortada » et « k.mortada » sont le même compte.
// La connexion applique la même règle (src/auth.ts).
export const usernameSchema = z
  .string()
  .trim()
  .min(3, "Au moins 3 caractères")
  .max(32, "32 caractères maximum")
  .regex(/^[a-zA-Z0-9._-]+$/, "Lettres, chiffres, point, tiret et underscore uniquement")
  .transform((value) => value.toLowerCase());

export const passwordSchema = z
  .string()
  .min(8, "Au moins 8 caractères")
  .max(72, "72 caractères maximum");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Adresse email invalide").max(255, "255 caractères maximum"));

const fullNameSchema = z.string().trim().min(1, "Champ obligatoire").max(120, "120 caractères maximum");

// Un <select> vide envoie "" : c'est « aucune équipe ».
const teamIdSchema = z.preprocess(
  (value) => (value === "" ? null : value),
  z.cuid("Équipe invalide").nullable(),
);

/** LIT-02 : création d'un compte par un administrateur. */
export const createUserSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  fullName: fullNameSchema,
  password: passwordSchema,
  role: roleSchema.default("MEMBER"),
  teamId: teamIdSchema.optional(),
});

/**
 * LIT-02 : mise à jour partielle, désactivation ou réactivation.
 * L'identifiant ne change pas : c'est la clé de connexion et du journal.
 */
export const updateUserSchema = z
  .object({
    fullName: fullNameSchema.optional(),
    email: emailSchema.optional(),
    role: roleSchema.optional(),
    teamId: teamIdSchema.optional(),
    isActive: z.boolean().optional(),
    // Champ laissé vide dans le formulaire de modification : mot de passe inchangé.
    password: z.preprocess((value) => (value === "" ? undefined : value), passwordSchema.optional()),
  })
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    message: "Aucune modification.",
  });

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
