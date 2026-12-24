import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, listMaintenancePlans, createMaintenancePlan } = vi.hoisted(() => ({
  auth: vi.fn(),
  listMaintenancePlans: vi.fn(),
  createMaintenancePlan: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/maintenance-plans", () => ({
  listMaintenancePlans,
  createMaintenancePlan,
}));

import { ApiError } from "@/lib/errors";
import { GET, POST } from "./route";

const EQUIPMENT_ID = "clx0000000000000000000001";
const valid = { equipmentId: EQUIPMENT_ID, intervalMonths: 6 };

const PLAN = {
  id: "plan-1",
  equipmentId: EQUIPMENT_ID,
  intervalMonths: 6,
  lastDoneAt: null,
  nextDueAt: "2027-06-24T00:00:00.000Z",
  isActive: true,
  equipment: { id: EQUIPMENT_ID, reference: "OSC-001", designation: "Oscilloscope" },
};

function post(payload: unknown) {
  return POST(
    new Request("http://localhost/api/maintenance-plans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
    }),
  );
}

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  listMaintenancePlans.mockReset();
  createMaintenancePlan.mockReset();
  listMaintenancePlans.mockResolvedValue([PLAN]);
  createMaintenancePlan.mockResolvedValue(PLAN);
});

describe("GET /api/maintenance-plans (LIT-23)", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(401);
    expect(listMaintenancePlans).not.toHaveBeenCalled();
  });

  it("403 pour les rôles sans intervention:manage", async () => {
    for (const role of ["TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"] as Role[]) {
      signedInAs(role);
      const response = await GET();
      expect(response.status).toBe(403);
    }
    expect(listMaintenancePlans).not.toHaveBeenCalled();
  });

  it("200 avec la liste pour l'administrateur", async () => {
    signedInAs("ADMIN");
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([PLAN]);
  });
});

describe("POST /api/maintenance-plans (LIT-23)", () => {
  it("401 sans session, 403 pour les autres rôles", async () => {
    auth.mockResolvedValue(null);
    expect((await post(valid)).status).toBe(401);

    for (const role of ["TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"] as Role[]) {
      signedInAs(role);
      expect((await post(valid)).status).toBe(403);
    }
    expect(createMaintenancePlan).not.toHaveBeenCalled();
  });

  it("400 si le corps n'est pas du JSON lisible", async () => {
    signedInAs("ADMIN");
    expect((await post("{")).status).toBe(400);
    expect(createMaintenancePlan).not.toHaveBeenCalled();
  });

  it("422 si la périodicité ou le matériel est invalide", async () => {
    signedInAs("ADMIN");
    expect((await post({ ...valid, intervalMonths: 0 })).status).toBe(422);
    expect((await post({ ...valid, intervalMonths: 61 })).status).toBe(422);
    expect((await post({ equipmentId: "invalide", intervalMonths: 6 })).status).toBe(422);
    expect(createMaintenancePlan).not.toHaveBeenCalled();
  });

  it("201 pour l'administrateur, avec la session comme auteur", async () => {
    signedInAs("ADMIN");
    const response = await post({ ...valid, lastDoneAt: "2026-01-15" });
    expect(response.status).toBe(201);
    expect(createMaintenancePlan).toHaveBeenCalledWith(
      { equipmentId: EQUIPMENT_ID, intervalMonths: 6, lastDoneAt: "2026-01-15" },
      "user-1",
    );
    expect(await response.json()).toEqual(PLAN);
  });

  it("propage 409 si un plan actif existe déjà", async () => {
    signedInAs("ADMIN");
    createMaintenancePlan.mockRejectedValueOnce(
      new ApiError("PLAN_ALREADY_EXISTS", 409, "Un plan préventif actif existe déjà pour ce matériel."),
    );
    const response = await post(valid);
    expect(response.status).toBe(409);
  });
});
