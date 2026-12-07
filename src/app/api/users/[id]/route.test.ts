import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, getUser, updateUser } = vi.hoisted(() => ({
  auth: vi.fn(),
  getUser: vi.fn(),
  updateUser: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/users", () => ({ getUser, updateUser }));

import { PATCH } from "./route";

function patch(body: unknown) {
  return PATCH(
    new Request("http://localhost/api/users/user-2", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: "user-2" }) },
  );
}

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "admin-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  updateUser.mockReset();
  updateUser.mockResolvedValue({ id: "user-2", isActive: false });
});

describe("PATCH /api/users/[id]", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    expect((await patch({ isActive: false })).status).toBe(401);
  });

  it.each<Role>(["TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"])("403 pour %s", async (role) => {
    signedInAs(role);
    expect((await patch({ isActive: false })).status).toBe(403);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("422 sur une requête qui ne modifie rien", async () => {
    signedInAs("ADMIN");
    expect((await patch({})).status).toBe(422);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("200 : désactivation transmise au service avec l'auteur", async () => {
    signedInAs("ADMIN");
    const response = await patch({ isActive: false });
    expect(response.status).toBe(200);
    expect(updateUser).toHaveBeenCalledWith("user-2", { isActive: false }, "admin-1");
  });
});
