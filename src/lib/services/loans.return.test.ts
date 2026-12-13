import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { EquipmentStatus, LoanStatus } from "@prisma/client";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { canTransition, returnLoan } from "./loans";

/**
 * LIT-12 — « L'état est saisi au retour ; s'il est en panne, le matériel n'est
 * pas remis à disposition ». Test d'intégration sur PostgreSQL réel.
 */
const RUN = `r${Date.now().toString(36)}`;

let adminId: string;
let leadId: string;
let otherLeadId: string;
let memberId: string;
let teamId: string;
let otherTeamId: string;
let categoryId: string;

const equipmentIds: string[] = [];
const loanIds: string[] = [];
const userIds: string[] = [];
const teamIds: string[] = [];

async function apiError(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

async function makeLoan(
  suffix: string,
  options: {
    loanStatus?: LoanStatus;
    equipmentStatus?: EquipmentStatus;
    currentUserId?: string | null;
  } = {},
) {
  const equipment = await prisma.equipment.create({
    data: {
      reference: `${RUN}-${suffix}`,
      designation: `Matériel retour ${suffix}`,
      categoryId,
      status: options.equipmentStatus ?? "LOANED",
      currentUserId: options.currentUserId === undefined ? memberId : options.currentUserId,
    },
  });
  equipmentIds.push(equipment.id);

  const loan = await prisma.loan.create({
    data: {
      equipmentId: equipment.id,
      requesterId: memberId,
      startDate: new Date("2027-01-01T00:00:00.000Z"),
      endDate: new Date("2027-01-03T00:00:00.000Z"),
      status: options.loanStatus ?? "APPROVED",
      validatedById: adminId,
      validatedAt: new Date(),
    },
  });
  loanIds.push(loan.id);
  return { equipment, loan };
}

beforeAll(async () => {
  const team = await prisma.team.create({ data: { name: `${RUN}-Équipe A` } });
  const otherTeam = await prisma.team.create({ data: { name: `${RUN}-Équipe B` } });
  teamId = team.id;
  otherTeamId = otherTeam.id;
  teamIds.push(teamId, otherTeamId);

  const user = (username: string, role: "ADMIN" | "TEAM_LEAD" | "MEMBER", team?: string) =>
    prisma.user.create({
      data: {
        username: `${RUN}-${username}`,
        email: `${RUN}-${username}@test.local`,
        fullName: `Test LIT-12 ${username}`,
        passwordHash: "not-used",
        role,
        teamId: team,
      },
    });

  adminId = (await user("admin", "ADMIN")).id;
  leadId = (await user("lead", "TEAM_LEAD", teamId)).id;
  otherLeadId = (await user("other-lead", "TEAM_LEAD", otherTeamId)).id;
  memberId = (await user("member", "MEMBER", teamId)).id;
  userIds.push(adminId, leadId, otherLeadId, memberId);

  categoryId = (await prisma.category.create({ data: { name: `${RUN}-Catégorie` } })).id;
});

afterAll(async () => {
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { entityType: "Loan", entityId: { in: loanIds } },
        { entityType: "Equipment", entityId: { in: equipmentIds } },
      ],
    },
  });
  await prisma.loan.deleteMany({ where: { id: { in: loanIds } } });
  await prisma.equipment.deleteMany({ where: { id: { in: equipmentIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.team.deleteMany({ where: { id: { in: teamIds } } });
  await prisma.category.deleteMany({ where: { id: categoryId } });
  await prisma.$disconnect();
});

describe("LIT-12 — machine d'état", () => {
  it("n'autorise le retour que depuis APPROVED", () => {
    expect(canTransition("APPROVED", "return")).toBe(true);
    expect(canTransition("PENDING", "return")).toBe(false);
    expect(canTransition("REJECTED", "return")).toBe(false);
    expect(canTransition("RETURNED", "return")).toBe(false);
  });
});

describe("LIT-12 — enregistrer un retour", () => {
  it("remet le matériel disponible quand il revient en bon état", async () => {
    const { equipment, loan } = await makeLoan("GOOD");

    const returned = await returnLoan(loan.id, "GOOD", adminId);
    expect(returned.status).toBe("RETURNED");
    expect(returned.returnCondition).toBe("GOOD");
    expect(returned.returnedAt).not.toBeNull();

    const row = await prisma.equipment.findUnique({ where: { id: equipment.id } });
    expect(row?.status).toBe("AVAILABLE");
    expect(row?.currentUserId).toBeNull();

    const trace = await prisma.auditLog.findFirst({
      where: { entityType: "Loan", entityId: loan.id, action: "LOAN_RETURN" },
    });
    expect(trace?.userId).toBe(adminId);
    expect(trace?.payload).toMatchObject({ returnCondition: "GOOD", previousStatus: "LOANED" });
  });

  it("laisse le matériel en panne quand l'état saisi est BROKEN", async () => {
    const { equipment, loan } = await makeLoan("BROKEN");

    const returned = await returnLoan(loan.id, "BROKEN", adminId);
    expect(returned.status).toBe("RETURNED");
    expect(returned.returnCondition).toBe("BROKEN");

    const row = await prisma.equipment.findUnique({ where: { id: equipment.id } });
    expect(row?.status).toBe("BROKEN");
    expect(row?.currentUserId).toBeNull();
  });

  it("refuse un emprunt qui n'est pas validé", async () => {
    const { loan } = await makeLoan("PENDING", { loanStatus: "PENDING" });

    const error = await apiError(returnLoan(loan.id, "GOOD", adminId));
    expect(error.status).toBe(409);
    expect(error.code).toBe("INVALID_TRANSITION");
  });

  it("refuse un second retour", async () => {
    const { loan } = await makeLoan("TWICE");
    await returnLoan(loan.id, "GOOD", adminId);

    const error = await apiError(returnLoan(loan.id, "GOOD", adminId));
    expect(error.status).toBe(409);
    expect(error.code).toBe("INVALID_TRANSITION");
  });

  it("refuse si le matériel n'est pas marqué emprunté par ce demandeur", async () => {
    const { loan } = await makeLoan("NOT-LOANED", {
      equipmentStatus: "AVAILABLE",
      currentUserId: null,
    });

    const error = await apiError(returnLoan(loan.id, "GOOD", adminId));
    expect(error.status).toBe(409);
    expect(error.code).toBe("EQUIPMENT_NOT_LOANED");
  });

  it("404 sur un emprunt inconnu", async () => {
    const error = await apiError(returnLoan("clx0000000000000000000000", "GOOD", adminId));
    expect(error.status).toBe(404);
  });

  it("interdit à un responsable de traiter le retour d'une autre équipe", async () => {
    const { loan } = await makeLoan("TEAM");

    const error = await apiError(returnLoan(loan.id, "GOOD", otherLeadId));
    expect(error.status).toBe(403);

    const returned = await returnLoan(loan.id, "GOOD", leadId);
    expect(returned.status).toBe("RETURNED");
  });
});
