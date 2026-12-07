import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, restoreEquipment } = vi.hoisted(() => ({
  auth: vi.fn(),
  restoreEquipment: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/equipment", () => ({ restoreEquipment }));

import { ApiError } from "@/lib/errors";
import { POST } from "./route";

const context = { params: Promise.resolve({ id: "eq-1" }) };
const post = () => POST(new Request("http://localhost/api/equipment/eq-1/restore", { method: "POST" }), context);

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  restoreEquipment.mockReset();
  restoreEquipment.mockResolvedValue({ id: "eq-1", reference: "LIT-OSC-001", isArchived: false, status: "AVAILABLE" });
});

describe("POST /api/equipment/[id]/restore", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    expect((await post()).status).toBe(401);
    expect(restoreEquipment).not.toHaveBeenCalled();
  });

  it.each<Role>(["TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"])("403 pour %s", async (role) => {
    signedInAs(role);
    expect((await post()).status).toBe(403);
    expect(restoreEquipment).not.toHaveBeenCalled();
  });

  it("404 sur un identifiant inconnu", async () => {
    signedInAs("ADMIN");
    restoreEquipment.mockRejectedValueOnce(new ApiError("NOT_FOUND", 404, "Matériel introuvable."));
    expect((await post()).status).toBe(404);
  });

  it("200 pour un administrateur, avec l'auteur", async () => {
    signedInAs("ADMIN");
    const response = await post();
    expect(response.status).toBe(200);
    expect(restoreEquipment).toHaveBeenCalledWith("eq-1", "user-1");
  });
});
