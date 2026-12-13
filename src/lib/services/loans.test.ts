import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { approveLoan, canTransition, listEquipmentLoans, rejectLoan, requestLoan } from "./loans";

/**
 * LIT-10 — « Matériel déjà pris sur la période : demande impossible », « la
 * demande passe en attente ». Tests d'intégration sur PostgreSQL réel : le
 * chevauchement se vérifie dans une transaction avec verrou de ligne.
 */
const RUN = `l${Date.now().toString(36)}`;

let requesterId: string;
let categoryId: string;
let equipmentId: string;
let brokenId: string;
let archivedId: string;

async function apiError(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

function request(startDate: string, endDate: string, target = equipmentId) {
  return requestLoan({ equipmentId: target, startDate, endDate }, requesterId);
}

async function approved(startDate: string, endDate: string, target = equipmentId) {
  return prisma.loan.create({
    data: {
      equipmentId: target,
      requesterId,
      startDate: new Date(`${startDate}T00:00:00.000Z`),
      endDate: new Date(`${endDate}T00:00:00.000Z`),
      status: "APPROVED",
    },
  });
}

beforeAll(async () => {
  const requester = await prisma.user.create({
    data: {
      username: `${RUN}-membre`,
      email: `${RUN}-membre@test.local`,
      fullName: "Test LIT-10",
      passwordHash: "not-used",
      role: "MEMBER",
    },
  });
  requesterId = requester.id;

  const category = await prisma.category.create({ data: { name: `${RUN}-Catégorie` } });
  categoryId = category.id;

  const equipment = await prisma.equipment.create({
    data: { reference: `${RUN}-OSC`, designation: "Oscilloscope LIT-10", categoryId },
  });
  equipmentId = equipment.id;

  const broken = await prisma.equipment.create({
    data: {
      reference: `${RUN}-BROKEN`,
      designation: "Multimètre hors service",
      categoryId,
      status: "BROKEN",
    },
  });
  brokenId = broken.id;

  const archived = await prisma.equipment.create({
    data: {
      reference: `${RUN}-ARCH`,
      designation: "Générateur archivé",
      categoryId,
      status: "ARCHIVED",
      isArchived: true,
    },
  });
  archivedId = archived.id;
});

afterAll(async () => {
  const equipmentIds = [equipmentId, brokenId, archivedId];
  const loanIds = (
    await prisma.loan.findMany({
      where: { equipmentId: { in: equipmentIds } },
      select: { id: true },
    })
  ).map((loan) => loan.id);

  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { entityType: "Loan", entityId: { in: loanIds } },
        { entityType: "Equipment", entityId: { in: equipmentIds } },
      ],
    },
  });
  await prisma.loan.deleteMany({ where: { equipmentId: { in: equipmentIds } } });
  await prisma.equipment.deleteMany({ where: { id: { in: equipmentIds } } });
  await prisma.category.deleteMany({ where: { id: categoryId } });
  await prisma.user.deleteMany({ where: { id: requesterId } });
  await prisma.$disconnect();
});

describe("LIT-10 — demande d'emprunt", () => {
  it("crée une demande en attente et l'écrit au journal", async () => {
    const loan = await request("2027-03-01", "2027-03-03");

    expect(loan.status).toBe("PENDING");
    expect(loan.requesterId).toBe(requesterId);
    expect(loan.startDate.toISOString()).toBe("2027-03-01T00:00:00.000Z");
    expect(loan.endDate.toISOString()).toBe("2027-03-03T00:00:00.000Z");

    const trace = await prisma.auditLog.findFirst({
      where: { entityType: "Loan", entityId: loan.id, action: "LOAN_REQUEST" },
    });
    expect(trace).not.toBeNull();
  });

  it("refuse une période qui chevauche un emprunt validé", async () => {
    await approved("2027-04-10", "2027-04-12");

    const error = await apiError(request("2027-04-11", "2027-04-13"));
    expect(error.status).toBe(409);
    expect(error.code).toBe("LOAN_OVERLAP");

    const created = await prisma.loan.count({
      where: { equipmentId, status: "PENDING", startDate: new Date("2027-04-11T00:00:00.000Z") },
    });
    expect(created).toBe(0);
  });

  it("refuse aussi une demande qui commence le dernier jour validé (bornes incluses)", async () => {
    await approved("2027-07-10", "2027-07-12");

    const error = await apiError(request("2027-07-12", "2027-07-14"));
    expect(error.status).toBe(409);
    expect(error.code).toBe("LOAN_OVERLAP");
  });

  it("accepte une période qui commence le lendemain d'un emprunt validé", async () => {
    await approved("2027-05-01", "2027-05-03");

    const loan = await request("2027-05-04", "2027-05-05");
    expect(loan.status).toBe("PENDING");
  });

  it("ne bloque pas sur un emprunt refusé", async () => {
    await prisma.loan.create({
      data: {
        equipmentId,
        requesterId,
        startDate: new Date("2027-06-01T00:00:00.000Z"),
        endDate: new Date("2027-06-05T00:00:00.000Z"),
        status: "REJECTED",
      },
    });

    const loan = await request("2027-06-02", "2027-06-03");
    expect(loan.status).toBe("PENDING");
  });

  it("refuse un matériel en panne ou archivé", async () => {
    const broken = await apiError(request("2027-08-01", "2027-08-02", brokenId));
    expect(broken.status).toBe(409);
    expect(broken.code).toBe("EQUIPMENT_NOT_LOANABLE");

    const archived = await apiError(request("2027-08-01", "2027-08-02", archivedId));
    expect(archived.status).toBe(409);
    expect(archived.code).toBe("EQUIPMENT_NOT_LOANABLE");
  });

  it("404 sur un matériel inconnu", async () => {
    const error = await apiError(request("2027-09-01", "2027-09-02", "clx0000000000000000000000"));
    expect(error.status).toBe(404);
  });

  it("ne liste que les périodes validées et les demandes en attente du demandeur", async () => {
    const other = await prisma.user.create({
      data: {
        username: `${RUN}-autre`,
        email: `${RUN}-autre@test.local`,
        fullName: "Autre membre LIT-10",
        passwordHash: "not-used",
        role: "MEMBER",
      },
    });
    const foreign = await prisma.loan.create({
      data: {
        equipmentId,
        requesterId: other.id,
        startDate: new Date("2027-10-01T00:00:00.000Z"),
        endDate: new Date("2027-10-02T00:00:00.000Z"),
        status: "PENDING",
      },
    });

    const { reserved, pending } = await listEquipmentLoans(equipmentId, requesterId);

    expect(reserved.length).toBeGreaterThan(0);
    expect(pending.length).toBeGreaterThan(0);
    expect(pending.some((loan) => loan.id === foreign.id)).toBe(false);

    await prisma.loan.delete({ where: { id: foreign.id } });
    await prisma.user.delete({ where: { id: other.id } });
  });
});


describe("LIT-11 — machine d'état", () => {
  it("n'autorise la validation et le refus que depuis PENDING", () => {
    expect(canTransition("PENDING", "approve")).toBe(true);
    expect(canTransition("PENDING", "reject")).toBe(true);
    expect(canTransition("APPROVED", "approve")).toBe(false);
    expect(canTransition("APPROVED", "reject")).toBe(false);
    expect(canTransition("REJECTED", "approve")).toBe(false);
    expect(canTransition("RETURNED", "reject")).toBe(false);
  });
});

describe("LIT-11 — valider ou refuser une demande", () => {
  async function servableEquipment(suffix: string) {
    return prisma.equipment.create({
      data: {
        reference: `${RUN}-${suffix}`,
        designation: `Matériel LIT-11 ${suffix}`,
        categoryId,
      },
      select: { id: true },
    });
  }

  async function cleanup(equipmentIds: string[], loanIds: string[], userIds: string[]) {
    await prisma.auditLog.deleteMany({
      where: {
        OR: [
          { entityType: "Loan", entityId: { in: loanIds } },
          { entityType: "Equipment", entityId: { in: equipmentIds } },
        ],
      },
    });
    await prisma.loan.deleteMany({ where: { equipmentId: { in: equipmentIds } } });
    await prisma.equipment.deleteMany({ where: { id: { in: equipmentIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }

  it("valide la demande, réserve le matériel au demandeur et journalise", async () => {
    const equipment = await servableEquipment("OK");
    const loan = await request("2027-06-01", "2027-06-03", equipment.id);

    const approved = await approveLoan(loan.id, requesterId);

    expect(approved.status).toBe("APPROVED");
    expect(approved.validatedById).toBe(requesterId);
    expect(approved.validatedAt).not.toBeNull();

    const reserved = await prisma.equipment.findUnique({ where: { id: equipment.id } });
    expect(reserved?.status).toBe("LOANED");
    expect(reserved?.currentUserId).toBe(requesterId);

    const trace = await prisma.auditLog.findFirst({
      where: { entityType: "Loan", entityId: loan.id, action: "LOAN_APPROVE" },
    });
    expect(trace).not.toBeNull();

    await cleanup([equipment.id], [loan.id], []);
  });

  it("refuse avec un motif visible par le demandeur", async () => {
    const equipment = await servableEquipment("REFUSE");
    const loan = await request("2027-07-01", "2027-07-02", equipment.id);

    const rejected = await rejectLoan(loan.id, requesterId, "Maintenance sur la période.");

    expect(rejected.status).toBe("REJECTED");
    expect(rejected.rejectReason).toBe("Maintenance sur la période.");

    const trace = await prisma.auditLog.findFirst({
      where: { entityType: "Loan", entityId: loan.id, action: "LOAN_REJECT" },
    });
    expect(trace).not.toBeNull();

    await cleanup([equipment.id], [loan.id], []);
  });

  it("refuse de traiter deux fois la même demande", async () => {
    const equipment = await servableEquipment("DOUBLE");
    const loan = await request("2027-08-01", "2027-08-02", equipment.id);
    await approveLoan(loan.id, requesterId);

    const error = await apiError(approveLoan(loan.id, requesterId));
    expect(error.status).toBe(409);
    expect(error.code).toBe("INVALID_TRANSITION");

    await cleanup([equipment.id], [loan.id], []);
  });

  it("interdit à un responsable de valider la demande d'une autre équipe", async () => {
    const team = await prisma.team.create({ data: { name: `${RUN}-Équipe` } });
    const member = await prisma.user.create({
      data: {
        username: `${RUN}-equipe`,
        email: `${RUN}-equipe@test.local`,
        fullName: "Membre autre équipe",
        passwordHash: "not-used",
        role: "MEMBER",
        teamId: team.id,
      },
    });
    const lead = await prisma.user.create({
      data: {
        username: `${RUN}-lead`,
        email: `${RUN}-lead@test.local`,
        fullName: "Responsable sans équipe",
        passwordHash: "not-used",
        role: "TEAM_LEAD",
      },
    });
    const equipment = await servableEquipment("TEAM");
    const loan = await requestLoan(
      { equipmentId: equipment.id, startDate: "2027-09-01", endDate: "2027-09-02" },
      member.id,
    );

    const error = await apiError(approveLoan(loan.id, lead.id));
    expect(error.status).toBe(403);

    await cleanup([equipment.id], [loan.id], [member.id, lead.id]);
    await prisma.team.delete({ where: { id: team.id } });
  });
});
