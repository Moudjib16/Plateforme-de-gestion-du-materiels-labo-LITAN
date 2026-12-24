import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, buildComponentsExportTable } = vi.hoisted(() => ({
  auth: vi.fn(),
  buildComponentsExportTable: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/exports", () => ({ buildComponentsExportTable }));

import { GET } from "./route";

const TABLE = {
  title: "Inventaire des composants",
  subtitle: "Tous les composants",
  sheetName: "Composants",
  emptyMessage: "Aucun composant.",
  columns: [{ header: "Nom" }],
  rows: [["Résistance 10k"]],
};

function makeRequest(query = "") {
  return new Request(`http://localhost/api/components/export${query}`, { method: "GET" });
}

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  buildComponentsExportTable.mockReset();
  buildComponentsExportTable.mockResolvedValue(TABLE);
});

describe("GET /api/components/export (LIT-24)", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    const res = await GET(makeRequest());
    expect(res.status).toBe(401);
  });

  it.each<Role>(["TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"])("403 pour %s", async (role) => {
    signedInAs(role);
    const res = await GET(makeRequest());
    expect(res.status).toBe(403);
  });

  it("reprend le filtre ?faible=1 et exporte en Excel ou PDF", async () => {
    signedInAs("ADMIN");
    const resLow = await GET(makeRequest("?format=xlsx&faible=1"));
    expect(resLow.status).toBe(200);
    expect(buildComponentsExportTable).toHaveBeenCalledWith(true);
    expect(resLow.headers.get("Content-Disposition")).toContain("litan-composants-stock-faible.xlsx");

    const resAll = await GET(makeRequest("?format=pdf"));
    expect(resAll.status).toBe(200);
    expect(buildComponentsExportTable).toHaveBeenCalledWith(false);
    expect(resAll.headers.get("Content-Disposition")).toContain("litan-composants.pdf");
  });
});
