import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, createUser, listUsers } = vi.hoisted(() => ({
  auth: vi.fn(),
  createUser: vi.fn(),
  listUsers: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/users", () => ({ createUser, listUsers }));

import { GET, POST } from "./route";

const valid = {
  username: "K.Mortada",
  email: "k.mortada@estin.dz",
  fullName: "Kara Mohamed Mortada",
  password: "motdepasse123",
  role: "MEMBER",
};

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "admin-1", role } });
}

const OTHER_ROLES: Role[] = ["TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"];

beforeEach(() => {
  auth.mockReset();
  createUser.mockReset();
  listUsers.mockReset();
  createUser.mockResolvedValue({ id: "user-1", username: "k.mortada" });
  listUsers.mockResolvedValue({ items: [], total: 0, active: 0, admins: 0 });
});

describe("POST /api/users", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    expect((await post(valid)).status).toBe(401);
    expect(createUser).not.toHaveBeenCalled();
  });

  it.each(OTHER_ROLES)("403 pour %s", async (role) => {
    signedInAs(role);
    expect((await post(valid)).status).toBe(403);
    expect(createUser).not.toHaveBeenCalled();
  });

  it("400 sur un corps qui n'est pas du JSON", async () => {
    signedInAs("ADMIN");
    expect((await post("{pas du json")).status).toBe(400);
  });

  it("422 avec les champs fautifs", async () => {
    signedInAs("ADMIN");
    const response = await post({ ...valid, password: "court" });
    expect(response.status).toBe(422);
    const payload = await response.json();
    expect(payload.error.details).toEqual([{ field: "password", message: "Au moins 8 caractères" }]);
    expect(createUser).not.toHaveBeenCalled();
  });

  it("201 pour l'administrateur, identifiant en minuscules, auteur transmis", async () => {
    signedInAs("ADMIN");
    const response = await post(valid);
    expect(response.status).toBe(201);
    expect(response.headers.get("Location")).toBe("/api/users/user-1");
    expect(createUser).toHaveBeenCalledWith(
      expect.objectContaining({ username: "k.mortada", role: "MEMBER" }),
      "admin-1",
    );
  });
});

describe("GET /api/users", () => {
  it.each(OTHER_ROLES)("403 pour %s", async (role) => {
    signedInAs(role);
    expect((await GET(new Request("http://localhost/api/users"))).status).toBe(403);
    expect(listUsers).not.toHaveBeenCalled();
  });

  it("200 en liste paginée pour l'administrateur", async () => {
    signedInAs("ADMIN");
    const response = await GET(new Request("http://localhost/api/users?page=2&pageSize=10"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ items: [], total: 0, page: 2, pageSize: 10 });
  });
});
