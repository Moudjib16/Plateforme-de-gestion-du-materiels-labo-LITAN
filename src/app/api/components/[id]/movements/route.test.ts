import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, getComponent, recordMovement } = vi.hoisted(() => ({
  auth: vi.fn(),
  getComponent: vi.fn(),
  recordMovement: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/components", () => ({
  getComponent,
  recordMovement,
  listComponents: vi.fn(),
  createComponent: vi.fn(),
  updateComponent: vi.fn(),
  deleteComponent: vi.fn(),
}));

import { ApiError } from "@/lib/errors";
import { GET, POST } from "./route";

const context = { params: Promise.resolve({ id: "cmp-1" }) };

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/components/cmp-1/movements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    context,
  );
}

const get = () => GET(new Request("http://localhost/api/components/cmp-1/movements"), context);

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  getComponent.mockReset();
  recordMovement.mockReset();
  getComponent.mockResolvedValue({ id: "cmp-1", quantity: 7, movements: [{ id: "mv-1", type: "OUT", quantity: 3 }] });
  recordMovement.mockResolvedValue({ movement: { id: "mv-2" }, component: { id: "cmp-1", quantity: 4 } });
});

describe("GET /api/components/[id]/movements", () => {
  it("401 sans session, 403 pour un invité", async () => {
    auth.mockResolvedValue(null);
    expect((await get()).status).toBe(401);

    signedInAs("GUEST");
    expect((await get()).status).toBe(403);
    expect(getComponent).not.toHaveBeenCalled();
  });

  it("200 avec le journal et le stock courant", async () => {
    signedInAs("MEMBER");
    const response = await get();
    expect(response.status).toBe(200);
    const body = (await response.json()) as { items: unknown[]; quantity: number };
    expect(body.quantity).toBe(7);
    expect(body.items).toHaveLength(1);
  });
});

describe("POST /api/components/[id]/movements", () => {
  it("403 pour un membre : le stock s'écrit en administrateur", async () => {
    for (const role of ["TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"] as Role[]) {
      signedInAs(role);
      expect((await post({ type: "OUT", quantity: 3 })).status).toBe(403);
    }
    expect(recordMovement).not.toHaveBeenCalled();
  });

  it("201 pour un administrateur, motif par défaut ADJUSTMENT", async () => {
    signedInAs("ADMIN");
    const response = await post({ type: "OUT", quantity: 3 });
    expect(response.status).toBe(201);
    expect(recordMovement).toHaveBeenCalledWith("cmp-1", { type: "OUT", quantity: 3, reason: "ADJUSTMENT" }, "user-1");
  });

  it("422 sur une quantité nulle ou un sens inconnu", async () => {
    signedInAs("ADMIN");
    expect((await post({ type: "OUT", quantity: 0 })).status).toBe(422);
    expect((await post({ type: "SIDEWAYS", quantity: 3 })).status).toBe(422);
    expect(recordMovement).not.toHaveBeenCalled();
  });

  it("409 INSUFFICIENT_STOCK remonté par le service", async () => {
    signedInAs("ADMIN");
    recordMovement.mockRejectedValueOnce(new ApiError("INSUFFICIENT_STOCK", 409, "Stock insuffisant : 2 disponible(s)."));
    const response = await post({ type: "OUT", quantity: 5, reason: "LOAN" });
    expect(response.status).toBe(409);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("INSUFFICIENT_STOCK");
  });
});
