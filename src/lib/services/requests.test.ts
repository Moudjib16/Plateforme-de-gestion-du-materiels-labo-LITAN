import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { createRequest, getRequestFormOptions, listMyRequests } from "./requests";

/**
 * LIT-18 — déclarer un besoin : type, justification et quantité obligatoires,
 * statut initial « en attente », et toutes ses demandes visibles par leur auteur.
 * Tests d'intégration sur PostgreSQL réel.
 */
const RUN = `q${Date.now().toString(36)}`;

let requesterId: string;
let otherId: string;
let componentId: string;
let firstRequestId: string;

async function apiError(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

type History = { status: string; at: string; byId: string }[];

beforeAll(async () => {
  const [requester, other] = await Promise.all([
    prisma.user.create({
      data: {
        username: `${RUN}-membre`,
        email: `${RUN}-membre@test.local`,
        fullName: "Demandeur LIT-18",
        passwordHash: "not-used",
        role: "MEMBER",
      },
    }),
    prisma.user.create({
      data: {
        username: `${RUN}-autre`,
        email: `${RUN}-autre@test.local`,
        fullName: "Autre membre LIT-18",
        passwordHash: "not-used",
        role: "MEMBER",
      },
    }),
  ]);
  requesterId = requester.id;
  otherId = other.id;

  const component = await prisma.component.create({
    data: { name: `${RUN}-Résistance`, type: "Résistance", quantity: 500, minThreshold: 100 },
  });
  componentId = component.id;
});

afterAll(async () => {
  const requests = await prisma.request.findMany({
    where: { requesterId: { in: [requesterId, otherId] } },
    select: { id: true },
  });
  const ids = requests.map((row) => row.id);
  await prisma.auditLog.deleteMany({ where: { entityType: "Request", entityId: { in: ids } } });
  await prisma.request.deleteMany({ where: { id: { in: ids } } });
  await prisma.component.deleteMany({ where: { id: componentId } });
  await prisma.user.deleteMany({ where: { id: { in: [requesterId, otherId] } } });
  await prisma.$disconnect();
});

describe("LIT-18 — déclaration d'un besoin", () => {
  it("crée un nouveau matériel en attente, avec sa première étape datée et sa trace d'audit", async () => {
    const created = await createRequest(
      {
        type: "NEW_EQUIPMENT",
        itemLabel: `${RUN} Oscilloscope 100 MHz`,
        justification: "Besoin pour les TP d'électronique.",
        quantity: 2,
      },
      requesterId,
    );
    firstRequestId = created.id;

    expect(created.status).toBe("PENDING");
    expect(created.requesterId).toBe(requesterId);
    expect(created.componentId).toBeNull();
    expect(created.quantity).toBe(2);

    const history = created.statusHistory as History;
    expect(history).toHaveLength(1);
    expect(history[0]?.status).toBe("PENDING");
    expect(history[0]?.byId).toBe(requesterId);
    expect(new Date(history[0]!.at).getTime()).toBe(created.createdAt.getTime());

    const trace = await prisma.auditLog.findFirst({
      where: { entityType: "Request", entityId: created.id, action: "REQUEST_CREATE" },
    });
    expect(trace).not.toBeNull();
  });

  it("crée un réapprovisionnement rattaché à un composant, sans toucher au stock", async () => {
    const created = await createRequest(
      {
        type: "REPLENISHMENT",
        itemLabel: "Résistance 10kΩ",
        componentId,
        justification: "Stock sous le seuil minimal.",
        quantity: 100,
      },
      requesterId,
    );

    expect(created.status).toBe("PENDING");
    expect(created.componentId).toBe(componentId);
    expect(created.component?.name).toBe(`${RUN}-Résistance`);

    const component = await prisma.component.findUniqueOrThrow({
      where: { id: componentId },
      select: { quantity: true },
    });
    expect(component.quantity).toBe(500);
  });

  it("refuse un composant inconnu sans créer de demande", async () => {
    const unknownId = "clx0000000000000000000009";
    const error = await apiError(
      createRequest(
        {
          type: "REPLENISHMENT",
          itemLabel: "Composant fantôme",
          componentId: unknownId,
          justification: "Test",
          quantity: 1,
        },
        requesterId,
      ),
    );

    expect(error.status).toBe(422);
    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.details?.[0]?.field).toBe("componentId");
    expect(await prisma.request.count({ where: { componentId: unknownId } })).toBe(0);
  });

  it("liste toutes les demandes de leur auteur, tous statuts confondus", async () => {
    await prisma.request.update({
      where: { id: firstRequestId },
      data: { status: "APPROVED" },
    });
    const otherRequest = await createRequest(
      {
        type: "NEW_EQUIPMENT",
        itemLabel: `${RUN} Demande d'un autre membre`,
        justification: "Ne doit pas apparaître chez le premier demandeur.",
        quantity: 1,
      },
      otherId,
    );

    const mine = await listMyRequests(requesterId);

    expect(mine.length).toBeGreaterThanOrEqual(2);
    expect(mine.every((row) => row.requesterId === requesterId)).toBe(true);
    expect(mine.some((row) => row.id === firstRequestId && row.status === "APPROVED")).toBe(true);
    expect(mine.some((row) => row.id === otherRequest.id)).toBe(false);
  });

  it("propose les composants existants au formulaire", async () => {
    const options = await getRequestFormOptions();
    expect(options.components.some((row) => row.id === componentId)).toBe(true);
  });
});
