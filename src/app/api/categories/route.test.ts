import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, listReferentials, createReferential, deleteReferential } = vi.hoisted(() => ({
  auth: vi.fn(),
  listReferentials: vi.fn(),
  createReferential: vi.fn(),
  deleteReferential: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/referentials", () => ({
  listReferentials,
  createReferential,
  deleteReferential,
  updateReferential: vi.fn(),
}));

import { ApiError } from "@/lib/errors";
import { GET, POST } from "./route";
import { DELETE } from "./[id]/route";

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

const context = { params: Promise.resolve({ id: "cat-1" }) };

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  listReferentials.mockReset();
  createReferential.mockReset();
  deleteReferential.mockReset();
  listReferentials.mockResolvedValue([{ id: "cat-1", name: "Oscilloscopes", usage: 4, isArchived: false }]);
  createReferential.mockResolvedValue({ id: "cat-2", name: "Multimètres" });
  deleteReferential.mockResolvedValue(undefined);
});

describe("GET /api/categories", () => {
  it("401 sans session, 403 hors administrateur", async () => {
    auth.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);

    for (const role of ["TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"] as Role[]) {
      signedInAs(role);
      expect((await GET()).status).toBe(403);
    }
    expect(listReferentials).not.toHaveBeenCalled();
  });

  it("200 avec l'enveloppe paginée et le nombre d'usages", async () => {
    signedInAs("ADMIN");
    const response = await GET();
    expect(response.status).toBe(200);
    const body = (await response.json()) as { items: { usage: number }[]; total: number };
    expect(body.total).toBe(1);
    expect(body.items[0]?.usage).toBe(4);
  });
});

describe("POST /api/categories", () => {
  it("201 avec l'en-tête Location", async () => {
    signedInAs("ADMIN");
    const response = await post({ name: "Multimètres" });
    expect(response.status).toBe(201);
    expect(response.headers.get("Location")).toBe("/api/categories/cat-2");
  });

  it("422 sur un nom vide", async () => {
    signedInAs("ADMIN");
    const response = await post({ name: "  " });
    expect(response.status).toBe(422);
  });

  it("409 quand le nom est déjà pris", async () => {
    signedInAs("ADMIN");
    createReferential.mockRejectedValueOnce(new ApiError("CONFLICT", 409, "Ce nom est déjà pris."));
    const response = await post({ name: "Multimètres" });
    expect(response.status).toBe(409);
  });
});

describe("DELETE /api/categories/[id]", () => {
  it("409 CATEGORY_IN_USE quand la catégorie sert", async () => {
    signedInAs("ADMIN");
    deleteReferential.mockRejectedValueOnce(
      new ApiError("CATEGORY_IN_USE", 409, "Cette catégorie est utilisée par du matériel."),
    );
    const response = await DELETE(new Request("http://localhost/api/categories/cat-1", { method: "DELETE" }), context);
    expect(response.status).toBe(409);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("CATEGORY_IN_USE");
  });

  it("204 quand la catégorie est libre", async () => {
    signedInAs("ADMIN");
    const response = await DELETE(new Request("http://localhost/api/categories/cat-1", { method: "DELETE" }), context);
    expect(response.status).toBe(204);
    expect(deleteReferential).toHaveBeenCalledWith("category", "cat-1", "user-1");
  });
});
