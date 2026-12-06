import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, createEquipment } = vi.hoisted(() => ({
  auth: vi.fn(),
  createEquipment: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/equipment", () => ({ createEquipment }));

import { POST } from "./route";

const valid = {
  designation: "Oscilloscope numérique 100 MHz",
  reference: "lit-osc-001",
  categoryId: "clx0000000000000000000001",
  status: "AVAILABLE",
};

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/equipment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  createEquipment.mockReset();
  createEquipment.mockResolvedValue({ id: "eq-1", reference: "LIT-OSC-001" });
});

describe("POST /api/equipment", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    const response = await post(valid);
    expect(response.status).toBe(401);
    expect(createEquipment).not.toHaveBeenCalled();
  });

  it.each<Role>(["TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"])("403 pour %s", async (role) => {
    signedInAs(role);
    const response = await post(valid);
    expect(response.status).toBe(403);
    expect(createEquipment).not.toHaveBeenCalled();
  });

  it("400 sur un corps qui n'est pas du JSON", async () => {
    signedInAs("ADMIN");
    const response = await post("{pas du json");
    expect(response.status).toBe(400);
  });

  it("422 avec les champs fautifs quand un champ obligatoire manque", async () => {
    signedInAs("ADMIN");
    const response = await post({ ...valid, designation: "" });
    expect(response.status).toBe(422);
    const payload = await response.json();
    expect(payload.error.details).toEqual([{ field: "designation", message: "Champ obligatoire" }]);
    expect(createEquipment).not.toHaveBeenCalled();
  });

  it("201 pour l'administrateur, avec les données validées et l'auteur", async () => {
    signedInAs("ADMIN");
    const response = await post(valid);
    expect(response.status).toBe(201);
    expect(response.headers.get("Location")).toBe("/api/equipment/eq-1");
    expect(createEquipment).toHaveBeenCalledWith(
      expect.objectContaining({ reference: "LIT-OSC-001" }),
      "user-1",
    );
  });
});
