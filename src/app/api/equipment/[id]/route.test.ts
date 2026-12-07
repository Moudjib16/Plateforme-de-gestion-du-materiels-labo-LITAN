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

function request(method: string, body?: unknown) {
  return new Request("http://localhost/api/equipment/eq-1", {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}

const get = () => GET(request("GET"), context);
const patch = (body: unknown) => PATCH(request("PATCH", body), context);
const del = () => DELETE(request("DELETE"), context);

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  getEquipment.mockReset();
  updateEquipment.mockReset();
  archiveEquipment.mockReset();
  getEquipment.mockResolvedValue({ id: "eq-1", reference: "LIT-OSC-001", isArchived: true, status: "ARCHIVED" });
  updateEquipment.mockResolvedValue({ id: "eq-1", reference: "LIT-OSC-001" });
  archiveEquipment.mockResolvedValue({ id: "eq-1", isArchived: true, status: "ARCHIVED" });
});

describe("GET /api/equipment/[id]", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
    expect(getEquipment).not.toHaveBeenCalled();
  });

  it("200 pour un membre : la fiche reste lisible après archivage", async () => {
    signedInAs("MEMBER");
    const response = await get();
    expect(response.status).toBe(200);
    expect(getEquipment).toHaveBeenCalledWith("eq-1");
  });

  it("404 sur un identifiant inconnu", async () => {
    signedInAs("ADMIN");
    getEquipment.mockRejectedValueOnce(new ApiError("NOT_FOUND", 404, "Matériel introuvable."));
    expect((await get()).status).toBe(404);
  });
});

describe("PATCH /api/equipment/[id]", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    expect((await patch({ designation: "X" })).status).toBe(401);
    expect(updateEquipment).not.toHaveBeenCalled();
  });

  it.each<Role>(["TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"])("403 pour %s", async (role) => {
    signedInAs(role);
    expect((await patch({ designation: "X" })).status).toBe(403);
    expect(updateEquipment).not.toHaveBeenCalled();
  });

  it("400 sur un corps qui n'est pas du JSON", async () => {
    signedInAs("ADMIN");
    expect((await patch("{pas du json")).status).toBe(400);
  });

  it("422 avec les champs fautifs", async () => {
    signedInAs("ADMIN");
    const response = await patch({ designation: "" });
    expect(response.status).toBe(422);
    const body = (await response.json()) as { error: { code: string; details: { field: string }[] } };
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details[0]?.field).toBe("designation");
    expect(updateEquipment).not.toHaveBeenCalled();
  });

  it("409 remonté par le service quand la référence est déjà prise", async () => {
    signedInAs("ADMIN");
    updateEquipment.mockRejectedValueOnce(new ApiError("CONFLICT", 409, "Cette référence existe déjà."));
    expect((await patch({ reference: "LIT-OSC-002" })).status).toBe(409);
  });

  it("200 pour l'administrateur, avec la référence normalisée et l'auteur", async () => {
    signedInAs("ADMIN");
    const response = await patch({ reference: " lit-osc-002 " });
    expect(response.status).toBe(200);
    expect(updateEquipment).toHaveBeenCalledWith("eq-1", { reference: "LIT-OSC-002" }, "user-1");
  });
});

describe("DELETE /api/equipment/[id]", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    expect((await del()).status).toBe(401);
    expect(archiveEquipment).not.toHaveBeenCalled();
  });

  it("403 pour un non-administrateur", async () => {
    signedInAs("MEMBER");
    expect((await del()).status).toBe(403);
    expect(archiveEquipment).not.toHaveBeenCalled();
  });

  it("409 quand un emprunt est en cours", async () => {
    signedInAs("ADMIN");
    archiveEquipment.mockRejectedValueOnce(
      new ApiError("EQUIPMENT_ON_LOAN", 409, "Ce matériel est engagé dans un emprunt."),
    );
    expect((await del()).status).toBe(409);
  });

  it("204 pour un administrateur : archivage, pas suppression", async () => {
    signedInAs("ADMIN");
    const response = await del();
    expect(response.status).toBe(204);
    expect(archiveEquipment).toHaveBeenCalledWith("eq-1", "user-1");
  });
});
