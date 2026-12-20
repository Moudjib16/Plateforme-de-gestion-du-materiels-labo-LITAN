import { describe, expect, it } from "vitest";
import { safeCallbackPath } from "./safe-redirect";

describe("safeCallbackPath", () => {
  it.each([
    "/",
    "/materiel/abc",
    "/materiel/abc?x=1#history",
    "/demandes?statut=en+attente",
  ])("accepte le chemin interne %s", (path) => {
    expect(safeCallbackPath(path)).toBe(path);
  });

  it.each([
    "//evil.example",
    "https://evil.example",
    "http://evil.example/path",
    "/\\evil.example",
    "\\evil.example",
    "/foo\\bar",
    "javascript:alert(1)",
    "materiel/abc",
    "",
    "/foo\nbar",
    "/foo\r\nSet-Cookie: x",
    "/foo\u0000bar",
  ])("rejette %j et renvoie le fallback", (value) => {
    expect(safeCallbackPath(value)).toBe("/");
  });

  it("rejette les valeurs non-chaînes", () => {
    for (const value of [undefined, null, 42, {}, ["/materiel/abc"], true]) {
      expect(safeCallbackPath(value)).toBe("/");
    }
  });

  it("respecte le fallback fourni", () => {
    expect(safeCallbackPath("//evil.example", "/login")).toBe("/login");
  });

  it("accepte une URL absolue de la même origine et la ramène à son chemin", () => {
    expect(
      safeCallbackPath(
        "http://localhost:3000/materiel/abc?x=1#history",
        "/",
        "http://localhost:3000",
      ),
    ).toBe("/materiel/abc?x=1#history");
  });

  it("refuse une URL absolue d'une autre origine", () => {
    expect(
      safeCallbackPath("https://evil.example/materiel/abc", "/", "http://localhost:3000"),
    ).toBe("/");
    expect(
      safeCallbackPath("https://localhost:3000/materiel/abc", "/", "http://localhost:3000"),
    ).toBe("/");
  });

  it("refuse une URL absolue de même origine dont le chemin est protocol-relative", () => {
    expect(
      safeCallbackPath("http://localhost:3000//evil.example", "/", "http://localhost:3000"),
    ).toBe("/");
  });

  it("refuse une URL absolue sans origine autorisée", () => {
    expect(safeCallbackPath("http://localhost:3000/materiel/abc")).toBe("/");
  });
});
