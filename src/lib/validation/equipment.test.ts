import { describe, expect, it } from "vitest";
import {
  assignEquipmentSchema,
  createEquipmentSchema,
  equipmentFiltersSchema,
  updateEquipmentSchema,
} from "./equipment";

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

function updateIssues(input: unknown) {
  const result = updateEquipmentSchema.safeParse(input);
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

describe("updateEquipmentSchema", () => {
  it("accepte une mise à jour partielle d'un seul champ", () => {
    expect(updateEquipmentSchema.parse({ designation: "Oscilloscope de table" })).toEqual({
      designation: "Oscilloscope de table",
    });
  });

  it("met la référence en majuscules", () => {
    expect(updateEquipmentSchema.parse({ reference: " lit-osc-002 " }).reference).toBe("LIT-OSC-002");
  });

  it("refuse une catégorie vide : elle est obligatoire", () => {
    expect(updateIssues({ categoryId: "" })).toEqual({
      categoryId: "Choisissez une catégorie",
    });
  });

  it("refuse les états « Emprunté » et « Archivé »", () => {
    expect(updateIssues({ status: "LOANED" })).toEqual({ status: "Choisissez un état" });
    expect(updateIssues({ status: "ARCHIVED" })).toEqual({ status: "Choisissez un état" });
  });

  it("efface les champs facultatifs laissés vides", () => {
    const parsed = updateEquipmentSchema.parse({
      supplierId: "",
      locationId: "",
      currentUserId: "",
      acquisitionDate: "",
      notes: "   ",
    });
    expect(parsed).toMatchObject({
      supplierId: null,
      locationId: null,
      currentUserId: null,
      acquisitionDate: null,
      notes: null,
    });
  });

  it("accepte null pour effacer explicitement un champ facultatif", () => {
    expect(
      updateEquipmentSchema.parse({ supplierId: null, locationId: null, currentUserId: null, notes: null }),
    ).toMatchObject({ supplierId: null, locationId: null, currentUserId: null, notes: null });
  });

  it("refuse une désignation vide", () => {
    expect(updateIssues({ designation: "  " })).toEqual({ designation: "Champ obligatoire" });
  });
});

describe("equipmentFiltersSchema", () => {
  it("un paramètre vide vaut « pas de filtre »", () => {
    expect(
      equipmentFiltersSchema.parse({ search: "  ", categoryId: "", locationId: "", status: "" }),
    ).toEqual({});
  });

  it("ignore les paramètres étrangers (pagination, notification)", () => {
    expect(equipmentFiltersSchema.parse({ page: "2", nouveau: "x", search: " osc " })).toEqual({
      search: "osc",
    });
  });

  it("lit la case « Disponibles uniquement »", () => {
    expect(equipmentFiltersSchema.parse({ available: "true" })).toEqual({ available: true });
  });

  it.each([
    [{ status: "ARCHIVED" }, "status"],
    [{ categoryId: "pas-un-id" }, "categoryId"],
    [{ search: "x".repeat(101) }, "search"],
  ])("refuse %o", (input, field) => {
    const result = equipmentFiltersSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual([field]);
  });
});

describe("assignEquipmentSchema", () => {
  it("accepte une affectation à un membre ou à une équipe", () => {
    expect(assignEquipmentSchema.parse({ userId: HOLDER })).toEqual({ userId: HOLDER });
    expect(assignEquipmentSchema.parse({ teamId: CATEGORY })).toEqual({ teamId: CATEGORY });
    expect(assignEquipmentSchema.parse({ userId: HOLDER, teamId: "" })).toEqual({
      userId: HOLDER,
      teamId: null,
    });
  });

  it("accepte le retrait explicite avec deux null ou deux chaînes vides", () => {
    expect(assignEquipmentSchema.parse({ userId: null, teamId: null })).toEqual({
      userId: null,
      teamId: null,
    });
    expect(assignEquipmentSchema.parse({ userId: "", teamId: "" })).toEqual({
      userId: null,
      teamId: null,
    });
  });

  it("refuse d'affecter à un membre et à une équipe en même temps", () => {
    const result = assignEquipmentSchema.safeParse({ userId: HOLDER, teamId: CATEGORY });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({
      path: ["teamId"],
      message: "Choisissez un membre ou une équipe, pas les deux.",
    });
  });

  it("refuse un corps vide ou un retrait ambigu", () => {
    expect(assignEquipmentSchema.safeParse({}).success).toBe(false);
    expect(assignEquipmentSchema.safeParse({ userId: null }).success).toBe(false);
  });

  it("refuse un identifiant invalide", () => {
    expect(assignEquipmentSchema.safeParse({ userId: "pas-un-cuid" }).success).toBe(false);
    expect(assignEquipmentSchema.safeParse({ teamId: "pas-un-cuid" }).success).toBe(false);
  });
});
