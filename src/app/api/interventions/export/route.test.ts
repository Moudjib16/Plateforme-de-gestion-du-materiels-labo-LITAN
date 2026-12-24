import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, buildInterventionsExportTable } = vi.hoisted(() => ({
  auth: vi.fn(),
  buildInterventionsExportTable: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/exports", () => ({ buildInterventionsExportTable }));

import { GET } from "./route";

const TABLE = {
  title: "Historique des interventions",
  sheetName: "Interventions",
  emptyMessage: "Aucune intervention.",
  columns: [{ header: "Référence" }],
  rows: [["OSC-001"]],
};

function makeRequest(query = "") {
  return new Request(`http://localhost/api/interventions/export${query}`, { method: "GET" });
}

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  buildInterventionsExportTable.mockReset();
  buildInterventionsExportTable.mockResolvedValue(TABLE);
});

describe("GET /api/interventions/export (LIT-24)", () => {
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

  it("reprend le filtre ?statut=ouvertes et exporte en Excel ou PDF", async () => {
    signedInAs("ADMIN");
    const resOpen = await GET(makeRequest("?format=xlsx&statut=ouvertes"));
    expect(resOpen.status).toBe(200);
    expect(buildInterventionsExportTable).toHaveBeenCalledWith(true);
    expect(resOpen.headers.get("Content-Disposition")).toContain("litan-pannes-ouvertes.xlsx");

    const resAll = await GET(makeRequest("?format=pdf"));
    expect(resAll.status).toBe(200);
    expect(buildInterventionsExportTable).toHaveBeenCalledWith(false);
    expect(resAll.headers.get("Content-Disposition")).toContain("litan-interventions.pdf");
  });
});
