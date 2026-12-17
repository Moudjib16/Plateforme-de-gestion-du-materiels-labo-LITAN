import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, assignEquipment } = vi.hoisted(() => ({
  auth: vi.fn(),
  assignEquipment: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/equipment", () => ({ assignEquipment }));

import { ApiError } from "@/lib/errors";
import { POST } from "./route";

const USER_ID = "clx0000000000000000000001";
const TEAM_ID = "clx0000000000000000000002";
const context = { params: Promise.resolve({ id: "eq-1" }) };

function makeRequest(body?: unknown) {
  return new Request("http://localhost/api/equipment/eq-1/assign", {
    method: "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "admin-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  assignEquipment.mockReset();
  assignEquipment.mockResolvedValue({ id: "eq-1", status: "ASSIGNED" });
});

describe("POST /api/equipment/[id]/assign", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    const response = await POST(makeRequest({ userId: USER_ID }), context);
    expect(response.status).toBe(401);
    expect(assignEquipment).not.toHaveBeenCalled();
  });

  it.each<Role>(["TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"])("403 pour %s", async (role) => {
    signedInAs(role);
    const response = await POST(makeRequest({ userId: USER_ID }), context);
    expect(response.status).toBe(403);
    expect(assignEquipment).not.toHaveBeenCalled();
  });

  it("400 sur un corps qui n'est pas du JSON", async () => {
    signedInAs("ADMIN");
    const response = await POST(makeRequest("{pas du json"), context);
    expect(response.status).toBe(400);
    expect(assignEquipment).not.toHaveBeenCalled();
  });

  it("422 quand membre et équipe sont envoyés ensemble ou absents", async () => {
    signedInAs("ADMIN");

    const both = await POST(makeRequest({ userId: USER_ID, teamId: TEAM_ID }), context);
    expect(both.status).toBe(422);

    const neither = await POST(makeRequest({}), context);
    expect(neither.status).toBe(422);

    expect(assignEquipment).not.toHaveBeenCalled();
  });

  it("409 remonté par le service (emprunt actif ou matériel en panne)", async () => {
    signedInAs("ADMIN");
    assignEquipment.mockRejectedValueOnce(
      new ApiError("EQUIPMENT_ON_LOAN", 409, "Ce matériel est engagé dans un emprunt."),
    );
    expect((await POST(makeRequest({ userId: USER_ID }), context)).status).toBe(409);

    assignEquipment.mockRejectedValueOnce(
      new ApiError("EQUIPMENT_NOT_ASSIGNABLE", 409, "Matériel en panne."),
    );
    expect((await POST(makeRequest({ teamId: TEAM_ID }), context)).status).toBe(409);
  });

  it("200 pour ADMIN : affectation à un membre, à une équipe, et retrait", async () => {
    signedInAs("ADMIN");

    expect((await POST(makeRequest({ userId: USER_ID }), context)).status).toBe(200);
    expect(assignEquipment).toHaveBeenCalledWith("eq-1", { userId: USER_ID }, "admin-1");

    expect((await POST(makeRequest({ teamId: TEAM_ID }), context)).status).toBe(200);
    expect(assignEquipment).toHaveBeenCalledWith("eq-1", { teamId: TEAM_ID }, "admin-1");

    expect(
      (await POST(makeRequest({ userId: null, teamId: null }), context)).status,
    ).toBe(200);
    expect(assignEquipment).toHaveBeenCalledWith(
      "eq-1",
      { userId: null, teamId: null },
      "admin-1",
    );
  });
});
