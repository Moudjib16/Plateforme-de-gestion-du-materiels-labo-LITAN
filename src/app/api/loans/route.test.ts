import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, requestLoan } = vi.hoisted(() => ({
  auth: vi.fn(),
  requestLoan: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/loans", () => ({ requestLoan }));

import { ApiError } from "@/lib/errors";
import { POST } from "./route";

const EQUIPMENT_ID = "clx0000000000000000000000";
const body = { equipmentId: EQUIPMENT_ID, startDate: "2027-01-10", endDate: "2027-01-12" };

function post(payload: unknown) {
  return POST(
    new Request("http://localhost/api/loans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
    }),
  );
}

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "user-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  requestLoan.mockReset();
  requestLoan.mockResolvedValue({
    id: "loan-1",
    equipmentId: EQUIPMENT_ID,
    requesterId: "user-1",
    startDate: new Date("2027-01-10T00:00:00.000Z"),
    endDate: new Date("2027-01-12T00:00:00.000Z"),
    status: "PENDING",
    createdAt: new Date("2026-12-13T10:00:00.000Z"),
  });
});

describe("POST /api/loans", () => {
  it("401 sans session", async () => {
    auth.mockResolvedValue(null);
    const response = await post(body);
    expect(response.status).toBe(401);
    expect(requestLoan).not.toHaveBeenCalled();
  });

  it("403 pour un invité : il ne peut pas emprunter", async () => {
    signedInAs("GUEST");
    const response = await post(body);
    expect(response.status).toBe(403);
    expect(requestLoan).not.toHaveBeenCalled();
  });

  it("201 pour chaque rôle autorisé, avec la session comme demandeur", async () => {
    for (const role of ["ADMIN", "TEAM_LEAD", "MEMBER", "ASSOCIATE"] as Role[]) {
      signedInAs(role);
      const response = await post(body);
      expect(response.status).toBe(201);
      expect(requestLoan).toHaveBeenLastCalledWith(body, "user-1");
    }
    const payload = (await (await post(body)).json()) as { status: string };
    expect(payload.status).toBe("PENDING");
  });

  it("422 quand la fin précède le début", async () => {
    signedInAs("MEMBER");
    const response = await post({ ...body, endDate: "2027-01-09" });
    expect(response.status).toBe(422);
    const payload = (await response.json()) as { error: { code: string; details: { field: string }[] } };
    expect(payload.error.code).toBe("VALIDATION_ERROR");
    expect(payload.error.details[0]?.field).toBe("endDate");
    expect(requestLoan).not.toHaveBeenCalled();
  });

  it("422 sur un identifiant de matériel invalide", async () => {
    signedInAs("MEMBER");
    expect((await post({ ...body, equipmentId: "pas-un-cuid" })).status).toBe(422);
  });

  it("400 sur un corps illisible", async () => {
    signedInAs("MEMBER");
    expect((await post("{")).status).toBe(400);
  });

  it("409 quand la période est déjà prise", async () => {
    signedInAs("MEMBER");
    requestLoan.mockRejectedValueOnce(
      new ApiError("LOAN_OVERLAP", 409, "Ce matériel est déjà emprunté du 10/01/2027 au 12/01/2027."),
    );
    const response = await post(body);
    expect(response.status).toBe(409);
    const payload = (await response.json()) as { error: { code: string } };
    expect(payload.error.code).toBe("LOAN_OVERLAP");
  });
});
