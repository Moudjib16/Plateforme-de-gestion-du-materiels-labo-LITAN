import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { closeIntervention, recordIntervention } from "./maintenance-admin";

/**
 * LIT-17 — « Clôturer une réparation remet le matériel disponible » et
 * « enregistrer les réparations et maintenances préventives ». Tests
 * d'intégration sur PostgreSQL réel.
 */
const RUN = `r${Date.now().toString(36)}`;

let actorId: string;
let categoryId: string;
let brokenId: string;
let multiId: string;
let archivedId: string;

async function apiError(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

beforeAll(async () => {
  const actor = await prisma.user.create({
    data: {
      username: `${RUN}-admin`,
      email: `${RUN}-admin@test.local`,
      fullName: "Admin LIT-17",
      passwordHash: "not-used",
      role: "ADMIN",
    },
  });
  actorId = actor.id;

  const category = await prisma.category.create({ data: { name: `${RUN}-Catégorie` } });
  categoryId = category.id;

  const broken = await prisma.equipment.create({
    data: {
      reference: `${RUN}-BROKEN`,
      designation: "Oscilloscope en panne",
      categoryId,
      status: "BROKEN",
    },
  });
  brokenId = broken.id;

  const multi = await prisma.equipment.create({
    data: {
      reference: `${RUN}-MULTI`,
      designation: "Station avec deux pannes",
      categoryId,
      status: "BROKEN",
    },
  });
  multiId = multi.id;

  const archived = await prisma.equipment.create({
    data: {
      reference: `${RUN}-ARCH`,
      designation: "Matériel archivé",
      categoryId,
      status: "ARCHIVED",
      isArchived: true,
    },
  });
  archivedId = archived.id;
});

afterAll(async () => {
  const equipmentIds = [brokenId, multiId, archivedId];
  await prisma.auditLog.deleteMany({
    where: { entityType: "Equipment", entityId: { in: equipmentIds } },
  });
  await prisma.intervention.deleteMany({ where: { equipmentId: { in: equipmentIds } } });
  await prisma.equipment.deleteMany({ where: { id: { in: equipmentIds } } });
  await prisma.category.deleteMany({ where: { id: categoryId } });
  await prisma.user.deleteMany({ where: { id: actorId } });
  await prisma.$disconnect();
});

async function openIntervention(equipmentId: string, description: string) {
  return prisma.intervention.create({
    data: { equipmentId, type: "CORRECTIVE", status: "OPEN", description, reportedById: actorId },
  });
}

describe("LIT-17 — clôturer une intervention", () => {
  it("clôture, enregistre résultat/intervenant/coût et remet le matériel disponible", async () => {
    const intervention = await openIntervention(brokenId, "Ne s'allume plus.");
    const closed = await closeIntervention(
      intervention.id,
      { result: "Fusible remplacé.", technician: "Atelier ESTIN", cost: 450 },
      actorId,
    );

    expect(closed.status).toBe("CLOSED");
    expect(closed.result).toBe("Fusible remplacé.");
    expect(closed.technician).toBe("Atelier ESTIN");
    expect(Number(closed.cost)).toBe(450);
    expect(closed.closedAt).not.toBeNull();

    const equipment = await prisma.equipment.findUnique({ where: { id: brokenId } });
    expect(equipment?.status).toBe("AVAILABLE");

    const trace = await prisma.auditLog.findFirst({
      where: { entityType: "Equipment", entityId: brokenId, action: "INTERVENTION_CLOSE" },
    });
    expect(trace).not.toBeNull();
  });

  it("laisse le matériel en panne s'il reste une autre intervention ouverte", async () => {
    const first = await openIntervention(multiId, "Voie 1 HS.");
    const second = await openIntervention(multiId, "Ventilateur bloqué.");

    await closeIntervention(first.id, { result: "Voie 1 réparée." }, actorId);
    const stillBroken = await prisma.equipment.findUnique({ where: { id: multiId } });
    expect(stillBroken?.status).toBe("BROKEN");

    await closeIntervention(second.id, { result: "Ventilateur nettoyé." }, actorId);
    const available = await prisma.equipment.findUnique({ where: { id: multiId } });
    expect(available?.status).toBe("AVAILABLE");
  });

  it("refuse de clôturer deux fois la même intervention", async () => {
    const intervention = await openIntervention(multiId, "Panne test.");
    await closeIntervention(intervention.id, { result: "Réparé." }, actorId);

    const error = await apiError(
      closeIntervention(intervention.id, { result: "Encore réparé." }, actorId),
    );
    expect(error.status).toBe(409);
    expect(error.code).toBe("INVALID_TRANSITION");
  });
});

describe("LIT-17 — enregistrer une intervention réalisée", () => {
  it("enregistre une maintenance préventive clôturée dans l'historique", async () => {
    const recorded = await recordIntervention(
      {
        equipmentId: multiId,
        type: "PREVENTIVE",
        date: "2026-12-10",
        technician: "Prestataire",
        cost: 1200,
        result: "Nettoyage complet et étalonnage.",
      },
      actorId,
    );

    expect(recorded.status).toBe("CLOSED");
    expect(recorded.type).toBe("PREVENTIVE");
    expect(recorded.date.toISOString()).toBe("2026-12-10T00:00:00.000Z");
    expect(recorded.closedAt?.toISOString()).toBe("2026-12-10T00:00:00.000Z");
    expect(Number(recorded.cost)).toBe(1200);
  });

  it("refuse un matériel archivé", async () => {
    const error = await apiError(
      recordIntervention(
        {
          equipmentId: archivedId,
          type: "CORRECTIVE",
          date: "2026-12-10",
          result: "Réparation sur matériel archivé.",
        },
        actorId,
      ),
    );
    expect(error.status).toBe(409);
    expect(error.code).toBe("EQUIPMENT_ARCHIVED");
  });
});
