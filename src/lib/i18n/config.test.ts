import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, resolveLocale } from "./config";

describe("resolveLocale", () => {
  it("retombe sur le français par défaut", () => {
    expect(resolveLocale(undefined)).toBe(DEFAULT_LOCALE);
    expect(resolveLocale("")).toBe("fr");
    expect(resolveLocale("de")).toBe("fr");
  });

  it("accepte l'anglais", () => {
    expect(resolveLocale("en")).toBe("en");
    expect(resolveLocale("fr")).toBe("fr");
  });
});
