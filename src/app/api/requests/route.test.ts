import type { Role } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, createRequest, listMyRequests } = vi.hoisted(() => ({
  auth: vi.fn(),
  createRequest: vi.fn(),
  listMyRequests: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/requests", () => ({ createRequest, listMyRequests }));

import { GET, POST } from "./route";

const COMPONENT_ID = "clx0000000000000000000001";
const valid = {
  type: "NEW_EQUIPMENT",
  itemLabel: "Oscilloscope 100 MHz",
  justification: "Besoin pour les TP d'électronique.",
  quantity: 2,
};

function post(payload: unknown) {
  return POST(
    new Request("http://localhost/api/requests", {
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
  createRequest.mockReset();
  listMyRequests.mockReset();
  listMyRequests.mockResolvedValue([
    { id: "req-1", requesterId: "user-1", type: "NEW_EQUIPMENT", status: "PENDING" },
  ]);
  createRequest.mockResolvedValue({
    id: "req-2",
    requesterId: "user-1",
    ...valid,
    componentId: null,
    status: "PENDING",
    statusHistory: [],
  });
});

describe("GET /api/requests", () => {
  it("401 sans session, 403 pour un invité", async () => {
    auth.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);

    signedInAs("GUEST");
    expect((await GET()).status).toBe(403);
    expect(listMyRequests).not.toHaveBeenCalled();
  });

  it("200 avec l'enveloppe de liste pour les rôles autorisés, limitée à la session", async () => {
    for (const role of ["ADMIN", "TEAM_LEAD", "MEMBER", "ASSOCIATE"] as Role[]) {
      signedInAs(role);
      const response = await GET();
      expect(response.status).toBe(200);
      expect(listMyRequests).toHaveBeenLastCalledWith("user-1");
    }
    const payload = (await (await GET()).json()) as {
      items: { id: string }[];
      total: number;
      page: number;
      pageSize: number;
    };
    expect(payload.items[0]?.id).toBe("req-1");
    expect(payload.total).toBe(1);
    expect(payload.page).toBe(1);
    expect(payload.pageSize).toBe(1);
  });
});

describe("POST /api/requests", () => {
  it("401 sans session, 403 pour un invité", async () => {
    auth.mockResolvedValue(null);
    expect((await post(valid)).status).toBe(401);

    signedInAs("GUEST");
    expect((await post(valid)).status).toBe(403);
    expect(createRequest).not.toHaveBeenCalled();
  });

  it("201 pour un membre, avec la session comme demandeur et la quantité typée", async () => {
    signedInAs("MEMBER");
    const response = await post({ ...valid, quantity: "2" });
    expect(response.status).toBe(201);
    expect(createRequest).toHaveBeenCalledWith(
      expect.objectContaining({ ...valid, quantity: 2 }),
      "user-1",
    );
  });

  it("201 pour les autres rôles autorisés", async () => {
    for (const role of ["ADMIN", "TEAM_LEAD", "ASSOCIATE"] as Role[]) {
      signedInAs(role);
      expect((await post(valid)).status).toBe(201);
    }
  });

  it("201 pour un réapprovisionnement rattaché à un composant", async () => {
    signedInAs("MEMBER");
    const response = await post({
      ...valid,
      type: "REPLENISHMENT",
      itemLabel: "Résistance 10kΩ",
      componentId: COMPONENT_ID,
    });
    expect(response.status).toBe(201);
    expect(createRequest).toHaveBeenCalledWith(
      expect.objectContaining({ type: "REPLENISHMENT", componentId: COMPONENT_ID }),
      "user-1",
    );
  });

  it("422 quand un champ obligatoire manque ou que la quantité est invalide", async () => {
    signedInAs("MEMBER");
    expect((await post({ ...valid, justification: "   " })).status).toBe(422);
    expect((await post({ ...valid, quantity: 0 })).status).toBe(422);
    expect((await post({ ...valid, type: "AUTRE" })).status).toBe(422);
    expect(createRequest).not.toHaveBeenCalled();
  });

  it("422 sur un réapprovisionnement sans composant ou un nouveau matériel avec composant", async () => {
    signedInAs("MEMBER");
    expect((await post({ ...valid, type: "REPLENISHMENT" })).status).toBe(422);
    expect((await post({ ...valid, componentId: COMPONENT_ID })).status).toBe(422);
    expect(createRequest).not.toHaveBeenCalled();
  });

  it("400 sur un corps illisible", async () => {
    signedInAs("MEMBER");
    expect((await post("{")).status).toBe(400);
  });
});
