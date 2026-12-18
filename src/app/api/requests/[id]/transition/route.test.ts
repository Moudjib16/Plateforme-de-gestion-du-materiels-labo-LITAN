import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, transitionRequest } = vi.hoisted(() => ({
  auth: vi.fn(),
  transitionRequest: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/requests", () => ({ transitionRequest }));

import { ApiError } from "@/lib/errors";
import { POST } from "./route";

const context = { params: Promise.resolve({ id: "req-1" }) };

function post(payload: unknown) {
  return POST(
    new Request("http://localhost/api/requests/req-1/transition", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
    }),
    context,
  );
}

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  transitionRequest.mockReset();
  transitionRequest.mockResolvedValue({
    id: "req-1",
    status: "APPROVED",
    statusHistory: [],
  });
});

describe("POST /api/requests/[id]/transition", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    const response = await post({ status: "APPROVED" });
    expect(response.status).toBe(401);
    expect(transitionRequest).not.toHaveBeenCalled();
  });

  it("403 pour un membre, un associé ou un invité", async () => {
    for (const role of ["MEMBER", "ASSOCIATE", "GUEST"] as Role[]) {
      signedInAs(role);
      const response = await post({ status: "APPROVED" });
      expect(response.status).toBe(403);
    }
    expect(transitionRequest).not.toHaveBeenCalled();
  });

  it("200 pour un administrateur ou un responsable d'équipe, avec la session comme auteur", async () => {
    for (const role of ["ADMIN", "TEAM_LEAD"] as Role[]) {
      signedInAs(role);
      const response = await post({ status: "APPROVED" });
      expect(response.status).toBe(200);
      expect(transitionRequest).toHaveBeenLastCalledWith("req-1", "APPROVED", "user-1");
    }
    const payload = (await (await post({ status: "APPROVED" })).json()) as { status: string };
    expect(payload.status).toBe("APPROVED");
  });

  it("422 sur une étape inconnue, absente ou un corps illisible", async () => {
    signedInAs("ADMIN");
    expect((await post({ status: "DONE" })).status).toBe(422);
    expect((await post({})).status).toBe(422);
    expect((await post("{")).status).toBe(400);
    expect(transitionRequest).not.toHaveBeenCalled();
  });

  it("409 INVALID_TRANSITION quand le service refuse un saut d'étape", async () => {
    signedInAs("ADMIN");
    transitionRequest.mockRejectedValueOnce(
      new ApiError(
        "INVALID_TRANSITION",
        409,
        "Étape impossible : cette demande ne peut pas passer directement à cette étape.",
      ),
    );
    const response = await post({ status: "DELIVERED" });
    expect(response.status).toBe(409);
    const payload = (await response.json()) as { error: { code: string } };
    expect(payload.error.code).toBe("INVALID_TRANSITION");
  });

  it("403 quand la demande appartient à une autre équipe", async () => {
    signedInAs("TEAM_LEAD");
    transitionRequest.mockRejectedValueOnce(
      new ApiError("FORBIDDEN", 403, "Cette demande appartient à une autre équipe."),
    );
    const response = await post({ status: "APPROVED" });
    expect(response.status).toBe(403);
    const payload = (await response.json()) as { error: { code: string } };
    expect(payload.error.code).toBe("FORBIDDEN");
  });
});
