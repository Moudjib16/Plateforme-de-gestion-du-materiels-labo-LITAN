import { describe, expect, it } from "vitest";
import { createUserSchema, updateUserSchema } from "./user";

const valid = {
  username: "kadache",
  email: "a_kadache@estin.dz",
  fullName: "Kadache Ahmed Rami",
  password: "motdepasse123",
};

describe("createUserSchema", () => {
  it("accepte un compte valide et met MEMBER par défaut", () => {
    const parsed = createUserSchema.parse(valid);
    expect(parsed.role).toBe("MEMBER");
  });

  it("met l'identifiant et l'email en minuscules : un doublon par la casse reste un doublon", () => {
    const parsed = createUserSchema.parse({
      ...valid,
      username: "  K.Mortada ",
      email: " K.Mortada@ESTIN.dz ",
    });
    expect(parsed.username).toBe("k.mortada");
    expect(parsed.email).toBe("k.mortada@estin.dz");
  });

  it("refuse un identifiant avec espace ou accents", () => {
    expect(createUserSchema.safeParse({ ...valid, username: "kad ache" }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...valid, username: "kadaché" }).success).toBe(false);
  });

  it("refuse un identifiant trop court", () => {
    expect(createUserSchema.safeParse({ ...valid, username: "ka" }).success).toBe(false);
  });

  it("refuse un mot de passe de moins de 8 caractères", () => {
    expect(createUserSchema.safeParse({ ...valid, password: "12345678" }).success).toBe(true);
    expect(createUserSchema.safeParse({ ...valid, password: "1234567" }).success).toBe(false);
  });

  it("refuse une adresse email invalide", () => {
    expect(createUserSchema.safeParse({ ...valid, email: "pas-un-email" }).success).toBe(false);
  });

  it("refuse un rôle inconnu", () => {
    expect(createUserSchema.safeParse({ ...valid, role: "SUPER_ADMIN" }).success).toBe(false);
  });

  it("lit une équipe vide comme « aucune équipe »", () => {
    expect(createUserSchema.parse({ ...valid, teamId: "" }).teamId).toBeNull();
    expect(createUserSchema.safeParse({ ...valid, teamId: "pas-un-id" }).success).toBe(false);
  });
});

describe("updateUserSchema", () => {
  it("accepte une mise à jour partielle", () => {
    expect(updateUserSchema.parse({ isActive: false })).toEqual({ isActive: false });
  });

  it("refuse une désactivation qui n'est pas un booléen", () => {
    expect(updateUserSchema.safeParse({ isActive: "non" }).success).toBe(false);
  });

  it("garde le mot de passe actuel quand le champ est vide", () => {
    expect(updateUserSchema.parse({ fullName: "Islem Foudi", password: "" }).password).toBeUndefined();
    expect(updateUserSchema.safeParse({ password: "court" }).success).toBe(false);
  });

  it("refuse une requête qui ne modifie rien", () => {
    expect(updateUserSchema.safeParse({}).success).toBe(false);
  });

  it("ne laisse pas changer l'identifiant (champ ignoré, donc rien à modifier)", () => {
    expect(updateUserSchema.safeParse({ username: "autre" }).success).toBe(false);
  });
});
