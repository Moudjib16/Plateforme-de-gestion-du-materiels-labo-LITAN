import { afterEach, describe, expect, it, vi } from "vitest";
import { equipmentFicheUrl, equipmentQrSvg } from "./qr";

describe("equipmentFicheUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("utilise localhost:3000 par défaut sans AUTH_URL", () => {
    vi.stubEnv("AUTH_URL", "");
    delete process.env.AUTH_URL;
    expect(equipmentFicheUrl("abc")).toBe("http://localhost:3000/materiel/abc");
  });

  it("utilise AUTH_URL par défaut", () => {
    vi.stubEnv("AUTH_URL", "https://litan.example");
    expect(equipmentFicheUrl("abc")).toBe("https://litan.example/materiel/abc");
  });

  it("retombe sur localhost si AUTH_URL est vide", () => {
    expect(equipmentFicheUrl("abc", "")).toBe("http://localhost:3000/materiel/abc");
  });

  it("accepte une base personnalisée", () => {
    expect(equipmentFicheUrl("abc", "http://192.168.1.20:3000")).toBe(
      "http://192.168.1.20:3000/materiel/abc",
    );
  });

  it("retire les slashs de fin de base", () => {
    expect(equipmentFicheUrl("abc", "https://litan.example///")).toBe(
      "https://litan.example/materiel/abc",
    );
  });

  it("encode les caractères spéciaux de l'identifiant", () => {
    expect(equipmentFicheUrl("a/b c?d#e", "https://litan.example")).toBe(
      "https://litan.example/materiel/a%2Fb%20c%3Fd%23e",
    );
  });
});

describe("equipmentQrSvg", () => {
  it("retourne un SVG contenant le namespace", async () => {
    const svg = await equipmentQrSvg("https://litan.example/materiel/abc");
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
  });
});
