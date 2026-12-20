import { describe, expect, it } from "vitest";
import { createRequestSchema } from "./request";

const VALID_NEW = {
  type: "NEW_EQUIPMENT",
  itemLabel: "Oscilloscope 100 MHz",
  justification: "Besoin pour les TP d'électronique.",
  quantity: 2,
};

const COMPONENT_ID = "clx0000000000000000000001";

function issueFields(result: ReturnType<typeof createRequestSchema.safeParse>): string[] {
  expect(result.success).toBe(false);
  return result.success ? [] : result.error.issues.map((issue) => String(issue.path[0]));
}

describe("createRequestSchema (LIT-18)", () => {
  it("accepte un nouveau matériel sans composant et convertit la quantité du formulaire", () => {
    const parsed = createRequestSchema.parse({
      ...VALID_NEW,
      itemLabel: "  Oscilloscope 100 MHz  ",
      quantity: "2",
    });
    expect(parsed.itemLabel).toBe("Oscilloscope 100 MHz");
    expect(parsed.quantity).toBe(2);
    expect(parsed.componentId).toBeUndefined();
  });

  it("exige le type, l'objet, la justification et la quantité", () => {
    const fields = issueFields(createRequestSchema.safeParse({}));
    expect(fields).toEqual(expect.arrayContaining(["type", "itemLabel", "justification", "quantity"]));
  });

  it("refuse une justification vide ou faite d'espaces", () => {
    expect(issueFields(createRequestSchema.safeParse({ ...VALID_NEW, justification: "   " }))).toContain(
      "justification",
    );
  });

  it("refuse une quantité absente, nulle, négative, décimale ou non numérique", () => {
    for (const quantity of ["", "0", "-1", "1.5", "abc"]) {
      expect(
        issueFields(createRequestSchema.safeParse({ ...VALID_NEW, quantity })),
        `quantité « ${quantity} »`,
      ).toContain("quantity");
    }
  });

  it("refuse une quantité démesurée", () => {
    expect(issueFields(createRequestSchema.safeParse({ ...VALID_NEW, quantity: 100001 }))).toContain(
      "quantity",
    );
  });

  it("exige un composant pour un réapprovisionnement", () => {
    const fields = issueFields(
      createRequestSchema.safeParse({ ...VALID_NEW, type: "REPLENISHMENT", componentId: "" }),
    );
    expect(fields).toContain("componentId");
  });

  it("accepte un réapprovisionnement avec un composant valide", () => {
    const parsed = createRequestSchema.parse({
      ...VALID_NEW,
      type: "REPLENISHMENT",
      itemLabel: "Résistance 10kΩ",
      componentId: COMPONENT_ID,
    });
    expect(parsed.componentId).toBe(COMPONENT_ID);
  });

  it("refuse un composant sur un nouveau matériel", () => {
    const fields = issueFields(
      createRequestSchema.safeParse({ ...VALID_NEW, componentId: COMPONENT_ID }),
    );
    expect(fields).toContain("componentId");
  });
});
