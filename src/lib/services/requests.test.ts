import { describe, expect, it } from "vitest";
import { canTransitionRequest } from "./requests";

describe("canTransitionRequest", () => {
  it("autorise les seules arêtes du modèle", () => {
    expect(canTransitionRequest("PENDING", "APPROVED")).toBe(true);
    expect(canTransitionRequest("PENDING", "REJECTED")).toBe(true);
    expect(canTransitionRequest("APPROVED", "IN_PROGRESS")).toBe(true);
    expect(canTransitionRequest("IN_PROGRESS", "DELIVERED")).toBe(true);
  });

  it("refuse les sauts d'étape", () => {
    expect(canTransitionRequest("PENDING", "IN_PROGRESS")).toBe(false);
    expect(canTransitionRequest("PENDING", "DELIVERED")).toBe(false);
    expect(canTransitionRequest("APPROVED", "DELIVERED")).toBe(false);
  });

  it("refuse de revenir en arrière", () => {
    expect(canTransitionRequest("APPROVED", "PENDING")).toBe(false);
    expect(canTransitionRequest("IN_PROGRESS", "APPROVED")).toBe(false);
    expect(canTransitionRequest("DELIVERED", "IN_PROGRESS")).toBe(false);
  });

  it("ne sort jamais d'un état final", () => {
    for (const target of ["PENDING", "APPROVED", "IN_PROGRESS", "DELIVERED", "REJECTED"] as const) {
      expect(canTransitionRequest("DELIVERED", target)).toBe(false);
      expect(canTransitionRequest("REJECTED", target)).toBe(false);
    }
  });

  it("refuse un statut inchangé", () => {
    expect(canTransitionRequest("PENDING", "PENDING")).toBe(false);
    expect(canTransitionRequest("APPROVED", "APPROVED")).toBe(false);
  });
});
