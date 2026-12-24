import { describe, expect, it } from "vitest";
import { can, PERMISSIONS } from "./rbac";

describe("rbac", () => {
  it("un invité consulte le catalogue mais ne peut rien écrire ni lire l'historique", () => {
    expect(can("GUEST", "equipment:read")).toBe(true);
    expect(can("GUEST", "equipment:history")).toBe(false);
    expect(can("GUEST", "equipment:write")).toBe(false);
    expect(can("GUEST", "loan:request")).toBe(false);
  });

  it("l'historique d'un matériel est accessible aux quatre rôles hors invité", () => {
    expect(can("ADMIN", "equipment:history")).toBe(true);
    expect(can("TEAM_LEAD", "equipment:history")).toBe(true);
    expect(can("MEMBER", "equipment:history")).toBe(true);
    expect(can("ASSOCIATE", "equipment:history")).toBe(true);
    expect(can("GUEST", "equipment:history")).toBe(false);
  });

  it("un membre ne valide pas les emprunts, un responsable d'équipe oui", () => {
    expect(can("MEMBER", "loan:validate")).toBe(false);
    expect(can("TEAM_LEAD", "loan:validate")).toBe(true);
  });

  it("l'administrateur et le responsable d'équipe font avancer une demande", () => {
    expect(can("ADMIN", "request:transition")).toBe(true);
    expect(can("TEAM_LEAD", "request:transition")).toBe(true);
    expect(can("MEMBER", "request:transition")).toBe(false);
  });

  it("seul l'administrateur gère les comptes, affecte durablement et lit le journal", () => {
    expect(can("ADMIN", "user:manage")).toBe(true);
    expect(can("ADMIN", "audit:read")).toBe(true);
    expect(can("TEAM_LEAD", "audit:read")).toBe(false);
    expect(can("ADMIN", "equipment:assign")).toBe(true);
    expect(can("TEAM_LEAD", "equipment:assign")).toBe(false);
    expect(can("MEMBER", "equipment:assign")).toBe(false);
    expect(can("ASSOCIATE", "equipment:assign")).toBe(false);
    expect(can("GUEST", "equipment:assign")).toBe(false);
  });

  it("seul l'administrateur imprime une étiquette QR", () => {
    expect(can("ADMIN", "equipment:qr")).toBe(true);
    expect(can("TEAM_LEAD", "equipment:qr")).toBe(false);
    expect(can("MEMBER", "equipment:qr")).toBe(false);
    expect(can("ASSOCIATE", "equipment:qr")).toBe(false);
    expect(can("GUEST", "equipment:qr")).toBe(false);
  });

  it("seul l'administrateur consulte le tableau de bord", () => {
    expect(can("ADMIN", "dashboard:read")).toBe(true);
    expect(can("TEAM_LEAD", "dashboard:read")).toBe(false);
    expect(can("MEMBER", "dashboard:read")).toBe(false);
    expect(can("ASSOCIATE", "dashboard:read")).toBe(false);
    expect(can("GUEST", "dashboard:read")).toBe(false);
  });

  it("seul l'administrateur exporte l'inventaire et les historiques", () => {
    expect(can("ADMIN", "export:read")).toBe(true);
    expect(can("TEAM_LEAD", "export:read")).toBe(false);
    expect(can("MEMBER", "export:read")).toBe(false);
    expect(can("ASSOCIATE", "export:read")).toBe(false);
    expect(can("GUEST", "export:read")).toBe(false);
  });

  it("un rôle absent est refusé partout", () => {
    for (const permission of Object.keys(PERMISSIONS)) {
      expect(can(undefined, permission as keyof typeof PERMISSIONS)).toBe(false);
    }
  });
});
