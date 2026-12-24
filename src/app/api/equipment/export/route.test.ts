import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, buildEquipmentExportTable } = vi.hoisted(() => ({
  auth: vi.fn(),
  buildEquipmentExportTable: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/exports", () => ({ buildEquipmentExportTable }));

import { GET } from "./route";

const EMPTY_TABLE = {
  title: "Inventaire du matériel",
  subtitle: "Inventaire complet",
  sheetName: "Matériel",
  emptyMessage: "Aucun matériel.",
  columns: [{ header: "Référence" }],
  rows: [["OSC-001"]],
};

function makeRequest(query = "") {
  return new Request(`http://localhost/api/equipment/export${query}`, { method: "GET" });
}

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  buildEquipmentExportTable.mockReset();
  buildEquipmentExportTable.mockResolvedValue(EMPTY_TABLE);
});

describe("GET /api/equipment/export (LIT-24)", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    const res = await GET(makeRequest());
    expect(res.status).toBe(401);
    expect(buildEquipmentExportTable).not.toHaveBeenCalled();
  });

  it.each<Role>(["TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"])(
    "403 pour %s (réservé à l'administrateur)",
    async (role) => {
      signedInAs(role);
      const res = await GET(makeRequest("?format=xlsx"));
      expect(res.status).toBe(403);
      expect(buildEquipmentExportTable).not.toHaveBeenCalled();
    },
  );

  it("422 sur un format inconnu", async () => {
    signedInAs("ADMIN");
    const res = await GET(makeRequest("?format=csv"));
    expect(res.status).toBe(422);
    expect(buildEquipmentExportTable).not.toHaveBeenCalled();
  });

  it("200 en Excel par défaut et transmet les filtres actifs du catalogue", async () => {
    signedInAs("ADMIN");
    const res = await GET(makeRequest("?search=oscillo&status=BROKEN&available=true"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(buildEquipmentExportTable).toHaveBeenCalledWith({
      search: "oscillo",
      status: "BROKEN",
      available: true,
    });
  });

  it("200 en PDF pour l'administrateur", async () => {
    signedInAs("ADMIN");
    const res = await GET(makeRequest("?format=pdf&status=AVAILABLE"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(buildEquipmentExportTable).toHaveBeenCalledWith({ status: "AVAILABLE" });
    const buf = Buffer.from(await res.arrayBuffer());
    expect(buf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });
});
