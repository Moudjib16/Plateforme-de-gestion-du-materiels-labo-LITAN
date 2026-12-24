import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, listAuditLogs } = vi.hoisted(() => ({
  auth: vi.fn(),
  listAuditLogs: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/audit", () => ({ listAuditLogs }));

import * as routeModule from "./route";

function makeRequest(query = "") {
  return new Request(`http://localhost/api/audit${query}`, { method: "GET" });
}

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  listAuditLogs.mockReset();
  listAuditLogs.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
});

describe("GET /api/audit (LIT-21)", () => {
  it("est strictement en lecture seule : aucune méthode d'écriture n'est exposée", () => {
    expect("GET" in routeModule).toBe(true);
    expect("POST" in routeModule).toBe(false);
    expect("PATCH" in routeModule).toBe(false);
    expect("PUT" in routeModule).toBe(false);
    expect("DELETE" in routeModule).toBe(false);
  });

  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    const res = await routeModule.GET(makeRequest());
    expect(res.status).toBe(401);
    expect(listAuditLogs).not.toHaveBeenCalled();
  });

  it.each<Role>(["TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"])(
    "403 pour %s (réservé à l'administrateur)",
    async (role) => {
      signedInAs(role);
      const res = await routeModule.GET(makeRequest());
      expect(res.status).toBe(403);
      expect(listAuditLogs).not.toHaveBeenCalled();
    },
  );

  it("422 sur une période inversée ou une action invalide", async () => {
    signedInAs("ADMIN");
    const badRange = await routeModule.GET(makeRequest("?from=2026-12-10&to=2026-12-01"));
    expect(badRange.status).toBe(422);

    const badAction = await routeModule.GET(makeRequest("?action=invalid-action"));
    expect(badAction.status).toBe(422);
    expect(listAuditLogs).not.toHaveBeenCalled();
  });

  it("200 pour ADMIN avec filtres et pagination transmis au service", async () => {
    signedInAs("ADMIN");
    const payload = {
      items: [
        {
          id: "log-1",
          action: "LOGIN",
          entityType: "User",
          entityId: "user-1",
          payload: null,
          ip: "127.0.0.1",
          createdAt: "2026-12-20T10:00:00.000Z",
          user: { id: "user-1", fullName: "Administrateur LITAN", username: "admin" },
        },
      ],
      total: 1,
      page: 2,
      pageSize: 10,
    };
    listAuditLogs.mockResolvedValueOnce(payload);

    const res = await routeModule.GET(
      makeRequest("?action=LOGIN&from=2026-12-01&to=2026-12-24&page=2&pageSize=10"),
    );
    expect(res.status).toBe(200);
    expect(listAuditLogs).toHaveBeenCalledWith({
      action: "LOGIN",
      from: "2026-12-01",
      to: "2026-12-24",
      page: 2,
      pageSize: 10,
    });
    expect(await res.json()).toEqual(payload);
  });
});
