import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, setMaintenancePlanActive } = vi.hoisted(() => ({
  auth: vi.fn(),
  setMaintenancePlanActive: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/maintenance-plans", () => ({ setMaintenancePlanActive }));

import { ApiError } from "@/lib/errors";
import { PATCH } from "./route";

const context = { params: Promise.resolve({ id: "plan-1" }) };
const PLAN = {
  id: "plan-1",
  equipmentId: "eq-1",
  intervalMonths: 3,
  lastDoneAt: null,
  nextDueAt: "2027-03-24T00:00:00.000Z",
  isActive: false,
  equipment: { id: "eq-1", reference: "OSC-001", designation: "Oscilloscope" },
};

function patch(payload: unknown) {
  return PATCH(
    new Request("http://localhost/api/maintenance-plans/plan-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
    context,
  );
}

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  setMaintenancePlanActive.mockReset();
  setMaintenancePlanActive.mockResolvedValue(PLAN);
});

describe("PATCH /api/maintenance-plans/[id] (LIT-23)", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    const response = await patch({ isActive: false });
    expect(response.status).toBe(401);
    expect(setMaintenancePlanActive).not.toHaveBeenCalled();
  });

  it("403 pour les rôles sans intervention:manage", async () => {
    for (const role of ["TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"] as Role[]) {
      signedInAs(role);
      expect((await patch({ isActive: false })).status).toBe(403);
    }
    expect(setMaintenancePlanActive).not.toHaveBeenCalled();
  });

  it("422 si isActive n'est pas un booléen", async () => {
    signedInAs("ADMIN");
    expect((await patch({ isActive: "non" })).status).toBe(422);
    expect((await patch({})).status).toBe(422);
    expect(setMaintenancePlanActive).not.toHaveBeenCalled();
  });

  it("404 si le plan n'existe pas", async () => {
    signedInAs("ADMIN");
    setMaintenancePlanActive.mockRejectedValueOnce(
      new ApiError("NOT_FOUND", 404, "Plan de maintenance introuvable."),
    );
    expect((await patch({ isActive: false })).status).toBe(404);
  });

  it("200 pour l'administrateur, avec la session comme auteur", async () => {
    signedInAs("ADMIN");
    const response = await patch({ isActive: false });
    expect(response.status).toBe(200);
    expect(setMaintenancePlanActive).toHaveBeenCalledWith("plan-1", false, "user-1");
    expect(await response.json()).toEqual(PLAN);
  });
});
