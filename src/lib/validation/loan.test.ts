import { describe, expect, it } from "vitest";
import { returnLoanSchema } from "./loan";

function issues(input: unknown) {
  const result = returnLoanSchema.safeParse(input);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((i) => [i.path.join("."), i.message]));
}

describe("returnLoanSchema", () => {
  it.each(["GOOD", "BROKEN"])("accepte l'état %s", (returnCondition) => {
    expect(returnLoanSchema.parse({ returnCondition })).toEqual({ returnCondition });
  });

  it("refuse un état inconnu", () => {
    expect(issues({ returnCondition: "LOST" })).toEqual({
      returnCondition: "Choisissez l'état du matériel.",
    });
  });

  it("exige l'état", () => {
    expect(issues({})).toEqual({ returnCondition: "Choisissez l'état du matériel." });
  });
});
