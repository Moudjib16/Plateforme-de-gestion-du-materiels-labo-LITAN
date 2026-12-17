import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, listEquipmentHistory } = vi.hoisted(() => ({
  auth: vi.fn(),
  listEquipmentHistory: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/equipment-history", () => ({ listEquipmentHistory }));

import { ApiError } from "@/lib/errors";
import * as routeModule from "./route";

const context = { params: Promise.resolve({ id: "eq-1" }) };

function makeRequest(query = "") {
  return new Request(`http://localhost/api/equipment/eq-1/history${query}`, { method: "GET" });
}

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  listEquipmentHistory.mockReset();
  listEquipmentHistory.mockResolvedValue({ items: [], total: 0 });
});

describe("GET /api/equipment/[id]/history", () => {
  it("est strictement en lecture seule : aucune méthode d'écriture n'est exposée", () => {
    expect("GET" in routeModule).toBe(true);
    expect("POST" in routeModule).toBe(false);
    expect("PATCH" in routeModule).toBe(false);
    expect("PUT" in routeModule).toBe(false);
    expect("DELETE" in routeModule).toBe(false);
  });

  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    const response = await routeModule.GET(makeRequest(), context);
    expect(response.status).toBe(401);
    expect(listEquipmentHistory).not.toHaveBeenCalled();
  });

  it("403 pour un invité (GUEST exclu de l'historique)", async () => {
    signedInAs("GUEST");
    const response = await routeModule.GET(makeRequest(), context);
    expect(response.status).toBe(403);
    expect(listEquipmentHistory).not.toHaveBeenCalled();
  });

  it.each<Role>(["ADMIN", "TEAM_LEAD", "MEMBER", "ASSOCIATE"])(
    "200 pour %s avec pagination transmise au service",
    async (role) => {
      signedInAs(role);
      const entry = {
        id: "log-1",
        createdAt: "2026-12-17T10:00:00.000Z",
        action: "EQUIPMENT_CREATE",
        actor: { id: "user-1", fullName: "Administrateur LITAN" },
        target: null,
        details: { status: "AVAILABLE" },
      };
      listEquipmentHistory.mockResolvedValueOnce({ items: [entry], total: 1 });

      const response = await routeModule.GET(makeRequest("?page=2&pageSize=10"), context);
      expect(response.status).toBe(200);
      expect(listEquipmentHistory).toHaveBeenCalledWith("eq-1", {
        page: 2,
        pageSize: 10,
        skip: 10,
        take: 10,
      });
      expect(await response.json()).toEqual({
        items: [entry],
        total: 1,
        page: 2,
        pageSize: 10,
      });
    },
  );

  it("404 sur un matériel inconnu", async () => {
    signedInAs("MEMBER");
    listEquipmentHistory.mockRejectedValueOnce(
      new ApiError("NOT_FOUND", 404, "Matériel introuvable."),
    );
    const response = await routeModule.GET(makeRequest(), context);
    expect(response.status).toBe(404);
  });
});
