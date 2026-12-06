import { describe, expect, it } from "vitest";
import { normalizeUsername } from "./users";

describe("normalizeUsername", () => {
  it("retire les espaces de bord et replie la casse", () => {
    expect(normalizeUsername("  Kadache ")).toBe("kadache");
    expect(normalizeUsername("A.Kadache-1")).toBe("a.kadache-1");
  });

  it("est idempotent", () => {
    const once = normalizeUsername("  KAD.123 ");
    expect(normalizeUsername(once)).toBe(once);
  });

  it("renvoie une chaîne vide pour un identifiant vide", () => {
    expect(normalizeUsername("   ")).toBe("");
  });
});
