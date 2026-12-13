import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, returnLoan } = vi.hoisted(() => ({
  auth: vi.fn(),
  returnLoan: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/loans", () => ({ returnLoan }));

import { ApiError } from "@/lib/errors";
import { POST } from "./route";

const context = { params: Promise.resolve({ id: "loan-1" }) };

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/loans/loan-1/return", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    context,
  );
}

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  returnLoan.mockReset();
  returnLoan.mockResolvedValue({
    id: "loan-1",
    status: "RETURNED",
    returnCondition: "GOOD",
  });
});

describe("POST /api/loans/[id]/return", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    expect((await post({ returnCondition: "GOOD" })).status).toBe(401);
    expect(returnLoan).not.toHaveBeenCalled();
  });

  it.each<Role>(["MEMBER", "ASSOCIATE", "GUEST"])("403 pour %s", async (role) => {
    signedInAs(role);
    expect((await post({ returnCondition: "GOOD" })).status).toBe(403);
    expect(returnLoan).not.toHaveBeenCalled();
  });

  it("400 sur un corps illisible", async () => {
    signedInAs("ADMIN");
    expect((await post("{")).status).toBe(400);
  });

  it("422 quand l'état est inconnu", async () => {
    signedInAs("ADMIN");
    const response = await post({ returnCondition: "LOST" });
    expect(response.status).toBe(422);
    const body = (await response.json()) as { error: { code: string; details: { field: string }[] } };
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details[0]?.field).toBe("returnCondition");
    expect(returnLoan).not.toHaveBeenCalled();
  });

  it("404 quand l'emprunt n'existe pas", async () => {
    signedInAs("ADMIN");
    returnLoan.mockRejectedValueOnce(new ApiError("NOT_FOUND", 404, "Emprunt introuvable."));
    expect((await post({ returnCondition: "GOOD" })).status).toBe(404);
  });

  it("409 quand la transition est interdite", async () => {
    signedInAs("ADMIN");
    returnLoan.mockRejectedValueOnce(
      new ApiError("INVALID_TRANSITION", 409, "Cet emprunt a déjà été retourné."),
    );
    expect((await post({ returnCondition: "BROKEN" })).status).toBe(409);
  });

  it.each<Role>(["ADMIN", "TEAM_LEAD"])("200 pour %s, avec la session comme auteur", async (role) => {
    signedInAs(role);
    const response = await post({ returnCondition: "GOOD" });
    expect(response.status).toBe(200);
    expect(returnLoan).toHaveBeenLastCalledWith("loan-1", "GOOD", "user-1");
  });
});
