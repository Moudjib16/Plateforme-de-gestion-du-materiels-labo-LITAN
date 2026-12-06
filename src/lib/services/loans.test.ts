import { describe, expect, it } from "vitest";
import { canTransition, rangesOverlap } from "./loans";

const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

describe("rangesOverlap", () => {
  it("détecte un chevauchement partiel", () => {
    expect(rangesOverlap(day("2026-01-01"), day("2026-01-10"), day("2026-01-08"), day("2026-01-15"))).toBe(true);
  });

  it("détecte une inclusion totale", () => {
    expect(rangesOverlap(day("2026-01-01"), day("2026-01-31"), day("2026-01-10"), day("2026-01-12"))).toBe(true);
  });

  it("accepte deux périodes disjointes", () => {
    expect(rangesOverlap(day("2026-01-01"), day("2026-01-05"), day("2026-01-06"), day("2026-01-10"))).toBe(false);
    expect(rangesOverlap(day("2026-01-06"), day("2026-01-10"), day("2026-01-01"), day("2026-01-05"))).toBe(false);
  });

  it("considère les bornes comme incluses", () => {
    expect(rangesOverlap(day("2026-01-01"), day("2026-01-05"), day("2026-01-05"), day("2026-01-10"))).toBe(true);
  });
});

describe("canTransition", () => {
  it("autorise les arêtes du modèle", () => {
    expect(canTransition("PENDING", "approve")).toBe(true);
    expect(canTransition("PENDING", "reject")).toBe(true);
    expect(canTransition("PENDING", "cancel")).toBe(true);
    expect(canTransition("APPROVED", "return")).toBe(true);
  });

  it("refuse les sauts d'étape", () => {
    expect(canTransition("PENDING", "return")).toBe(false);
    expect(canTransition("APPROVED", "approve")).toBe(false);
    expect(canTransition("APPROVED", "reject")).toBe(false);
    expect(canTransition("REJECTED", "approve")).toBe(false);
  });

  it("ne sort jamais d'un état final", () => {
    for (const action of ["approve", "reject", "cancel", "return"] as const) {
      expect(canTransition("RETURNED", action)).toBe(false);
      expect(canTransition("CANCELLED", action)).toBe(false);
      expect(canTransition("REJECTED", action)).toBe(false);
    }
  });
});
