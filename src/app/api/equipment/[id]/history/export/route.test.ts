import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, buildEquipmentHistoryExportTable } = vi.hoisted(() => ({
  auth: vi.fn(),
  buildEquipmentHistoryExportTable: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/exports", () => ({ buildEquipmentHistoryExportTable }));

import { ApiError } from "@/lib/errors";
import { GET } from "./route";

const context = { params: Promise.resolve({ id: "eq-1" }) };

function makeRequest(query = "") {
  return new Request(`http://localhost/api/equipment/eq-1/history/export${query}`, { method: "GET" });
}

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  buildEquipmentHistoryExportTable.mockReset();
  buildEquipmentHistoryExportTable.mockResolvedValue({
    reference: "OSC-001",
    table: {
      title: "Historique — OSC-001",
      sheetName: "Historique",
      emptyMessage: "Aucun mouvement.",
      columns: [{ header: "Action" }],
      rows: [["Enregistrement"]],
    },
  });
});

describe("GET /api/equipment/[id]/history/export (LIT-24)", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    const res = await GET(makeRequest(), context);
    expect(res.status).toBe(401);
  });

  it.each<Role>(["TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"])("403 pour %s", async (role) => {
    signedInAs(role);
    const res = await GET(makeRequest("?format=pdf"), context);
    expect(res.status).toBe(403);
  });

  it("404 si le matériel n'existe pas", async () => {
    signedInAs("ADMIN");
    buildEquipmentHistoryExportTable.mockRejectedValueOnce(
      new ApiError("NOT_FOUND", 404, "Matériel introuvable."),
    );
    const res = await GET(makeRequest("?format=xlsx"), context);
    expect(res.status).toBe(404);
  });

  it("200 pour ADMIN avec le nom de fichier basé sur la référence", async () => {
    signedInAs("ADMIN");
    const res = await GET(makeRequest("?format=pdf"), context);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="litan-historique-osc-001.pdf"',
    );
    expect(buildEquipmentHistoryExportTable).toHaveBeenCalledWith("eq-1");
  });
});
