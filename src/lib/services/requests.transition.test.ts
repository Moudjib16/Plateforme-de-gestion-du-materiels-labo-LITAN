import type { Role } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import {
  createRequest,
  listRequestsToAdvance,
  readRequestHistory,
  transitionRequest,
} from "./requests";

/**
 * LIT-19 — suivi des demandes internes : aucun saut d'étape, chaque changement
 * daté et visible par le demandeur, avancement réservé aux responsables
 * (périmètre d'équipe) et administrateurs. Tests d'intégration PostgreSQL réel.
 */
const RUN = `t${Date.now().toString(36)}`;

let teamAId: string;
let teamBId: string;
let requesterAId: string;
let requesterBId: string;
let leadAId: string;
let leadBId: string;
let adminId: string;

const createdRequestIds: string[] = [];

async function apiError(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

async function newRequest(requesterId: string, itemLabel: string) {
  const request = await createRequest(
    {
      type: "NEW_EQUIPMENT",
      itemLabel,
      justification: "Test LIT-19",
      quantity: 1,
    },
    requesterId,
  );
  createdRequestIds.push(request.id);
  return request;
}

beforeAll(async () => {
  const teamA = await prisma.team.create({ data: { name: `${RUN}-Équipe A` } });
  const teamB = await prisma.team.create({ data: { name: `${RUN}-Équipe B` } });
  teamAId = teamA.id;
  teamBId = teamB.id;

  const makeUser = (suffix: string, role: Role, teamId?: string) =>
    prisma.user.create({
      data: {
        username: `${RUN}-${suffix}`,
        email: `${RUN}-${suffix}@test.local`,
        fullName: `Test ${suffix}`,
        passwordHash: "not-used",
        role,
        teamId,
      },
    });

  requesterAId = (await makeUser("demandeur-a", "MEMBER", teamAId)).id;
  requesterBId = (await makeUser("demandeur-b", "MEMBER", teamBId)).id;
  leadAId = (await makeUser("responsable-a", "TEAM_LEAD", teamAId)).id;
  leadBId = (await makeUser("responsable-b", "TEAM_LEAD", teamBId)).id;
  adminId = (await makeUser("admin", "ADMIN")).id;
});

afterAll(async () => {
  await prisma.auditLog.deleteMany({
    where: { entityType: "Request", entityId: { in: createdRequestIds } },
  });
  await prisma.request.deleteMany({
    where: { requesterId: { in: [requesterAId, requesterBId] } },
  });
  await prisma.user.deleteMany({ where: { username: { startsWith: `${RUN}-` } } });
  await prisma.team.deleteMany({ where: { id: { in: [teamAId, teamBId] } } });
  await prisma.$disconnect();
});

describe("LIT-19 — suivi d'une demande", () => {
  it("parcourt en attente → validée → en cours → livrée et date chaque changement", async () => {
    const created = await newRequest(requesterAId, `${RUN} Parcours`);
    expect(readRequestHistory(created.statusHistory).map((entry) => entry.status)).toEqual([
      "PENDING",
    ]);

    const approved = await transitionRequest(created.id, "APPROVED", adminId);
    expect(approved.status).toBe("APPROVED");
    const started = await transitionRequest(created.id, "IN_PROGRESS", adminId);
    expect(started.status).toBe("IN_PROGRESS");
    const delivered = await transitionRequest(created.id, "DELIVERED", adminId);
    expect(delivered.status).toBe("DELIVERED");

    const history = readRequestHistory(delivered.statusHistory);
    expect(history.map((entry) => entry.status)).toEqual([
      "PENDING",
      "APPROVED",
      "IN_PROGRESS",
      "DELIVERED",
    ]);
    expect(history.map((entry) => entry.byId)).toEqual([
      requesterAId,
      adminId,
      adminId,
      adminId,
    ]);
    const times = history.map((entry) => Date.parse(entry.at));
    expect(times.some(Number.isNaN)).toBe(false);
    expect(times).toEqual([...times].sort((a, b) => a - b));

    const traces = await prisma.auditLog.findMany({
      where: { entityType: "Request", entityId: created.id, action: "REQUEST_TRANSITION" },
    });
    expect(traces).toHaveLength(3);
  });

  it("refuse tout saut d'étape sans modifier la demande", async () => {
    const created = await newRequest(requesterAId, `${RUN} Saut`);

    for (const target of ["IN_PROGRESS", "DELIVERED"] as const) {
      const error = await apiError(transitionRequest(created.id, target, adminId));
      expect(error.status).toBe(409);
      expect(error.code).toBe("INVALID_TRANSITION");
    }

    await transitionRequest(created.id, "APPROVED", adminId);
    const skip = await apiError(transitionRequest(created.id, "DELIVERED", adminId));
    expect(skip.status).toBe(409);
    expect(skip.code).toBe("INVALID_TRANSITION");
    const rejectAfterApproval = await apiError(transitionRequest(created.id, "REJECTED", adminId));
    expect(rejectAfterApproval.code).toBe("INVALID_TRANSITION");

    const current = await prisma.request.findUniqueOrThrow({ where: { id: created.id } });
    expect(current.status).toBe("APPROVED");
    expect(readRequestHistory(current.statusHistory)).toHaveLength(2);
  });

  it("considère une demande livrée ou refusée comme terminale", async () => {
    const rejected = await newRequest(requesterAId, `${RUN} Refusée`);
    expect((await transitionRequest(rejected.id, "REJECTED", adminId)).status).toBe("REJECTED");
    const afterReject = await apiError(transitionRequest(rejected.id, "APPROVED", adminId));
    expect(afterReject.code).toBe("INVALID_TRANSITION");

    const delivered = await newRequest(requesterAId, `${RUN} Livrée`);
    await transitionRequest(delivered.id, "APPROVED", adminId);
    await transitionRequest(delivered.id, "IN_PROGRESS", adminId);
    await transitionRequest(delivered.id, "DELIVERED", adminId);
    const afterDelivery = await apiError(transitionRequest(delivered.id, "APPROVED", adminId));
    expect(afterDelivery.code).toBe("INVALID_TRANSITION");

    const row = await prisma.request.findUniqueOrThrow({ where: { id: rejected.id } });
    expect(readRequestHistory(row.statusHistory)).toHaveLength(2);
  });

  it("limite le responsable d'équipe aux demandes de son équipe", async () => {
    const request = await newRequest(requesterBId, `${RUN} Équipe B`);

    const outOfTeam = await apiError(transitionRequest(request.id, "APPROVED", leadAId));
    expect(outOfTeam.status).toBe(403);
    expect(outOfTeam.code).toBe("FORBIDDEN");

    const member = await apiError(transitionRequest(request.id, "APPROVED", requesterBId));
    expect(member.status).toBe(403);

    const unchanged = await prisma.request.findUniqueOrThrow({ where: { id: request.id } });
    expect(unchanged.status).toBe("PENDING");
    expect(readRequestHistory(unchanged.statusHistory)).toHaveLength(1);

    const approved = await transitionRequest(request.id, "APPROVED", leadBId);
    expect(approved.status).toBe("APPROVED");
  });

  it("404 sur une demande inconnue", async () => {
    const error = await apiError(
      transitionRequest("clx0000000000000000000000", "APPROVED", adminId),
    );
    expect(error.status).toBe(404);
  });

  it("deux transitions simultanées : une seule passe, sans doublon d'historique", async () => {
    const created = await newRequest(requesterAId, `${RUN} Course`);

    const results = await Promise.allSettled([
      transitionRequest(created.id, "APPROVED", adminId),
      transitionRequest(created.id, "REJECTED", adminId),
    ]);
    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const failed = results.filter((result) => result.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(failed).toHaveLength(1);

    const reason = (failed[0] as PromiseRejectedResult).reason;
    expect(reason).toBeInstanceOf(ApiError);
    expect((reason as ApiError).code).toBe("INVALID_TRANSITION");

    const final = await prisma.request.findUniqueOrThrow({ where: { id: created.id } });
    expect(["APPROVED", "REJECTED"]).toContain(final.status);
    expect(readRequestHistory(final.statusHistory).map((entry) => entry.status)).toEqual([
      "PENDING",
      final.status,
    ]);
  });

  it("liste les demandes à suivre selon le périmètre de l'acteur", async () => {
    const activeA = await newRequest(requesterAId, `${RUN} À suivre A`);
    const activeB = await newRequest(requesterBId, `${RUN} À suivre B`);
    const closedB = await newRequest(requesterBId, `${RUN} Clôturée B`);
    await transitionRequest(closedB.id, "REJECTED", adminId);

    const forLeadA = await listRequestsToAdvance(leadAId);
    expect(forLeadA.some((row) => row.id === activeA.id)).toBe(true);
    expect(forLeadA.some((row) => row.id === activeB.id)).toBe(false);

    const forAdmin = await listRequestsToAdvance(adminId);
    expect(forAdmin.some((row) => row.id === activeB.id)).toBe(true);
    expect(forAdmin.some((row) => row.id === closedB.id)).toBe(false);
    expect(forAdmin.every((row) => row.status !== "DELIVERED" && row.status !== "REJECTED")).toBe(
      true,
    );

    const forbidden = await apiError(listRequestsToAdvance(requesterAId));
    expect(forbidden.status).toBe(403);
  });
});
