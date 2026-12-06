import { describe, expect, it } from "vitest";
import { createEquipmentSchema } from "./equipment";

const CATEGORY = "clx0000000000000000000001";
const HOLDER = "clx0000000000000000000002";

const valid = {
  designation: "Oscilloscope numérique 100 MHz",
  reference: "LIT-OSC-001",
  categoryId: CATEGORY,
  status: "AVAILABLE",
};

function issues(input: unknown) {
  const result = createEquipmentSchema.safeParse(input);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((i) => [i.path.join("."), i.message]));
}

describe("createEquipmentSchema", () => {
  it("accepte un matériel avec les seuls champs obligatoires", () => {
    expect(createEquipmentSchema.parse(valid)).toEqual(valid);
  });

  it("refuse un formulaire vide en nommant chaque champ obligatoire", () => {
    expect(
      issues({ designation: "", reference: "  ", categoryId: "", status: "" }),
    ).toEqual({
      designation: "Champ obligatoire",
      reference: "Champ obligatoire",
      categoryId: "Choisissez une catégorie",
      status: "Choisissez un état",
    });
  });

  it("met la référence en majuscules pour que la casse ne crée pas de doublon", () => {
    expect(createEquipmentSchema.parse({ ...valid, reference: " lit-osc-001 " }).reference).toBe(
      "LIT-OSC-001",
    );
  });

  it("traite les listes et la date laissées vides comme non renseignées", () => {
    const parsed = createEquipmentSchema.parse({
      ...valid,
      supplierId: "",
      locationId: "",
      acquisitionDate: "",
      currentUserId: "",
      notes: "   ",
    });
    expect(parsed.supplierId).toBeUndefined();
    expect(parsed.locationId).toBeUndefined();
    expect(parsed.acquisitionDate).toBeUndefined();
    expect(parsed.currentUserId).toBeUndefined();
    expect(parsed.notes).toBeUndefined();
  });

  it("refuse une date qui n'en est pas une", () => {
    expect(issues({ ...valid, acquisitionDate: "14/09/2026" })).toEqual({
      acquisitionDate: "Date invalide",
    });
  });

  it("refuse « Emprunté » et « Archivé » à l'enregistrement", () => {
    expect(issues({ ...valid, status: "LOANED" })).toEqual({ status: "Choisissez un état" });
    expect(issues({ ...valid, status: "ARCHIVED" })).toEqual({ status: "Choisissez un état" });
  });

  it("exige l'utilisateur actuel d'un matériel affecté", () => {
    expect(issues({ ...valid, status: "ASSIGNED" })).toEqual({
      currentUserId: "Indiquez à qui le matériel est affecté.",
    });
    expect(issues({ ...valid, status: "ASSIGNED", currentUserId: HOLDER })).toEqual({});
  });

  it("refuse un utilisateur actuel sur un matériel disponible", () => {
    expect(issues({ ...valid, currentUserId: HOLDER })).toEqual({
      status: "Un matériel confié à quelqu'un est à l'état « Affecté ».",
    });
  });
});
