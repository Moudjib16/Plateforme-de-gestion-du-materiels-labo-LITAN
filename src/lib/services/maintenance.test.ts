import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { reportFailureSchema } from "@/lib/validation/maintenance";
import { reportFailure } from "./maintenance";

/**
 * LIT-16 — « Description obligatoire, photo facultative. Le matériel passe
 * "en panne" ». Tests d'intégration sur PostgreSQL réel : le verrou et le
 * changement d'état se font dans la même transaction que le journal.
 */
const RUN = `m${Date.now().toString(36)}`;

let reporterId: string;
let categoryId: string;
let availableId: string;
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
  const reporter = await prisma.user.create({
    data: {
      username: `${RUN}-membre`,
      email: `${RUN}-membre@test.local`,
      fullName: "Test LIT-16",
      passwordHash: "not-used",
      role: "MEMBER",
    },
  });
  reporterId = reporter.id;

  const category = await prisma.category.create({ data: { name: `${RUN}-Catégorie` } });
  categoryId = category.id;

  const available = await prisma.equipment.create({
    data: { reference: `${RUN}-OSC`, designation: "Oscilloscope LIT-16", categoryId },
  });
  availableId = available.id;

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
  const equipmentIds = [availableId, archivedId];
  await prisma.auditLog.deleteMany({
    where: { entityType: "Equipment", entityId: { in: equipmentIds } },
  });
  await prisma.intervention.deleteMany({ where: { equipmentId: { in: equipmentIds } } });
  await prisma.equipment.deleteMany({ where: { id: { in: equipmentIds } } });
  await prisma.category.deleteMany({ where: { id: categoryId } });
  await prisma.user.deleteMany({ where: { id: reporterId } });
  await prisma.$disconnect();
});

describe("LIT-16 — schéma de signalement", () => {
  it("exige une description et accepte une photo facultative", () => {
    const withoutPhoto = reportFailureSchema.safeParse({
      equipmentId: "ckx1234567890abcdefghijkl",
      description: "  Écran figé  ",
    });
    expect(withoutPhoto.success).toBe(true);
    if (withoutPhoto.success) expect(withoutPhoto.data.description).toBe("Écran figé");

    expect(
      reportFailureSchema.safeParse({
        equipmentId: "ckx1234567890abcdefghijkl",
        description: "Panne",
        photoUrl: "",
      }).success,
    ).toBe(true);
    expect(
      reportFailureSchema.safeParse({
        equipmentId: "ckx1234567890abcdefghijkl",
        description: "Panne",
        photoUrl: "javascript:alert(1)",
      }).success,
    ).toBe(false);
  });

  it("refuse une description vide ou trop courte", () => {
    expect(
      reportFailureSchema.safeParse({ equipmentId: "ckx1234567890abcdefghijkl", description: "  " })
        .success,
    ).toBe(false);
  });
});

describe("LIT-16 — signaler une panne", () => {
  it("ouvre une intervention corrective, passe le matériel en panne et journalise", async () => {
    const intervention = await reportFailure(
      {
        equipmentId: availableId,
        description: "La voie 2 dérive de 200 mV.",
        photoUrl: "https://exemple.test/photo.jpg",
      },
      reporterId,
    );

    expect(intervention.type).toBe("CORRECTIVE");
    expect(intervention.status).toBe("OPEN");
    expect(intervention.description).toBe("La voie 2 dérive de 200 mV.");
    expect(intervention.photoUrl).toBe("https://exemple.test/photo.jpg");
    expect(intervention.reportedById).toBe(reporterId);

    const equipment = await prisma.equipment.findUnique({ where: { id: availableId } });
    expect(equipment?.status).toBe("BROKEN");

    const trace = await prisma.auditLog.findFirst({
      where: { entityType: "Equipment", entityId: availableId, action: "INTERVENTION_REPORT" },
    });
    expect(trace).not.toBeNull();
  });

  it("refuse un second signalement tant que le matériel est en panne", async () => {
    const error = await apiError(
      reportFailure({ equipmentId: availableId, description: "Toujours en panne." }, reporterId),
    );
    expect(error.status).toBe(409);
    expect(error.code).toBe("ALREADY_BROKEN");
  });

  it("refuse un matériel archivé", async () => {
    const error = await apiError(
      reportFailure({ equipmentId: archivedId, description: "Panne sur matériel archivé." }, reporterId),
    );
    expect(error.status).toBe(409);
    expect(error.code).toBe("EQUIPMENT_ARCHIVED");
  });

  it("renvoie 404 pour un matériel inconnu", async () => {
    const error = await apiError(
      reportFailure(
        { equipmentId: "ckx1234567890abcdefghijkl", description: "Panne sur matériel absent." },
        reporterId,
      ),
    );
    expect(error.status).toBe(404);
  });
});
