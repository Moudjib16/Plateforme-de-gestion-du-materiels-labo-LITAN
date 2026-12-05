import { describe, expect, it } from "vitest";
import { parsePagination } from "./pagination";

describe("parsePagination", () => {
  it("applique les valeurs par défaut", () => {
    expect(parsePagination(new URLSearchParams())).toEqual({ page: 1, pageSize: 20, skip: 0, take: 20 });
  });

  it("calcule skip et take pour la page 3", () => {
    expect(parsePagination(new URLSearchParams("page=3&pageSize=10"))).toEqual({
      page: 3,
      pageSize: 10,
      skip: 20,
      take: 10,
    });
  });

  it("borne pageSize à 100 et page à 1", () => {
    const result = parsePagination(new URLSearchParams("page=-5&pageSize=5000"));
    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(100);
  });

  it("ignore les valeurs non numériques", () => {
    expect(parsePagination(new URLSearchParams("page=abc&pageSize="))).toEqual({
      page: 1,
      pageSize: 20,
      skip: 0,
      take: 20,
    });
  });
});
