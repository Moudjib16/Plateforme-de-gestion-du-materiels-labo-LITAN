import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, getEquipment, updateEquipment, archiveEquipment } = vi.hoisted(() => ({
  auth: vi.fn(),
  getEquipment: vi.fn(),
  updateEquipment: vi.fn(),
  archiveEquipment: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/equipment", () => ({ getEquipment, updateEquipment, archiveEquipment }));

import { ApiError } from "@/lib/errors";
import { DELETE, GET, PATCH } from "./route";

const context = { params: Promise.resolve({ id: "eq-1" }) };

function patch(body: unknown) {
  return PATCH(
    new Request("http://localhost/api/equipment/eq-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    context,
  );
}

const request = () => new Request("http://localhost/api/equipment/eq-1", { method: "DELETE" });

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  getEquipment.mockReset();
  updateEquipment.mockReset();
  archiveEquipment.mockReset();
  getEquipment.mockResolvedValue({ id: "eq-1", reference: "LIT-OSC-001", isArchived: false });
  updateEquipment.mockResolvedValue({ id: "eq-1", reference: "LIT-OSC-001" });
  archiveEquipment.mockResolvedValue({ id: "eq-1", isArchived: true });
});

describe("GET /api/equipment/[id]", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    expect((await GET(request(), context)).status).toBe(401);
    expect(getEquipment).not.toHaveBeenCalled();
  });

  it("200 pour un membre : la fiche reste lisible après archivage", async () => {
    signedInAs("MEMBER");
    const response = await GET(request(), context);
    expect(response.status).toBe(200);
    expect(getEquipment).toHaveBeenCalledWith("eq-1");
  });
});

describe("PATCH /api/equipment/[id]", () => {
  it("403 pour un non-administrateur", async () => {
    for (const role of ["TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"] as Role[]) {
      signedInAs(role);
      expect((await patch({ designation: "X" })).status).toBe(403);
    }
    expect(updateEquipment).not.toHaveBeenCalled();
  });

  it("200 et 422 selon le corps", async () => {
    signedInAs("ADMIN");
    expect((await patch({ designation: "Oscilloscope de table" })).status).toBe(200);

    const invalid = await patch({ designation: "" });
    expect(invalid.status).toBe(422);
    const body = (await invalid.json()) as { error: { code: string; details: { field: string }[] } };
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details[0]?.field).toBe("designation");
  });

  it("409 remonté par le service quand la référence est déjà prise", async () => {
    signedInAs("ADMIN");
    updateEquipment.mockRejectedValueOnce(
      new ApiError("CONFLICT", 409, "Cette référence existe déjà."),
    );
    const response = await patch({ reference: "LIT-OSC-002" });
    expect(response.status).toBe(409);
  });
});

describe("DELETE /api/equipment/[id]", () => {
  it("403 pour un non-administrateur", async () => {
    signedInAs("MEMBER");
    expect((await DELETE(request(), context)).status).toBe(403);
    expect(archiveEquipment).not.toHaveBeenCalled();
  });

  it("204 pour un administrateur : archivage, pas suppression", async () => {
    signedInAs("ADMIN");
    const response = await DELETE(request(), context);
    expect(response.status).toBe(204);
    expect(archiveEquipment).toHaveBeenCalledWith("eq-1", "user-1");
  });
});
