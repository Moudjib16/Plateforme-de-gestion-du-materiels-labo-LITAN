import { describe, expect, it } from "vitest";
import { computeNextDue, duePlans } from "./maintenance";

describe("computeNextDue", () => {
  it("ajoute les mois demandés au jour près", () => {
    expect(computeNextDue(new Date("2026-01-15T09:30:00Z"), 1)).toEqual(
      new Date("2026-02-15T09:30:00Z"),
    );
    expect(computeNextDue(new Date("2026-01-15T09:30:00Z"), 12)).toEqual(
      new Date("2027-01-15T09:30:00Z"),
    );
  });

  it("borne la fin de mois au dernier jour du mois cible", () => {
    expect(computeNextDue(new Date("2026-01-31T08:00:00Z"), 1)).toEqual(
      new Date("2026-02-28T08:00:00Z"),
    );
    expect(computeNextDue(new Date("2024-01-31T08:00:00Z"), 1)).toEqual(
      new Date("2024-02-29T08:00:00Z"),
    );
  });

  it("traverse les changements d'année", () => {
    expect(computeNextDue(new Date("2026-11-30T00:00:00Z"), 3)).toEqual(
      new Date("2027-02-28T00:00:00Z"),
    );
  });
});

describe("duePlans", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  const plans = [
    { id: "a", isActive: true, nextDueAt: new Date("2026-12-01T00:00:00Z") },
    { id: "b", isActive: true, nextDueAt: new Date("2026-12-05T12:00:00Z") },
    { id: "c", isActive: true, nextDueAt: new Date("2027-01-01T00:00:00Z") },
    { id: "d", isActive: false, nextDueAt: new Date("2026-01-01T00:00:00Z") },
  ];

  it("garde les plans actifs échus, échéance égale incluse", () => {
    expect(duePlans(plans, now).map((plan) => plan.id)).toEqual(["a", "b"]);
  });

  it("ignore les plans inactifs et les échéances futures", () => {
    const due = duePlans(plans, now);
    expect(due.some((plan) => plan.id === "c")).toBe(false);
    expect(due.some((plan) => plan.id === "d")).toBe(false);
  });

  it("renvoie une liste vide sans plan", () => {
    expect(duePlans([], now)).toEqual([]);
  });
});
