import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { assignEquipmentSchema, createEquipmentSchema, updateEquipmentSchema } from "@/lib/validation/equipment";
import {
  archiveEquipment,
  assignEquipment,
  createEquipment,
  restoreEquipment,
  updateEquipment,
} from "./equipment";
import { requestLoan } from "./loans";

/**
 * LIT-14 — « L'affectation change l'utilisateur actuel et entre dans l'historique.
 * Un matériel affecté n'est pas proposé à l'emprunt. »
 * Test d'intégration sur PostgreSQL réel.
 */
const RUN = `a${Date.now().toString(36)}`;
const UNKNOWN_ID = "clx0000000000000000000000";

let adminId: string;
let memberId: string;
let inactiveUserId: string;
let teamId: string;
let archivedTeamId: string;
let categoryId: string;
const equipmentIds: string[] = [];
const loanIds: string[] = [];

async function apiError(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

async function makeEquipment(suffix: string, status: "AVAILABLE" | "BROKEN" | "MAINTENANCE" = "AVAILABLE") {
  const equipment = await createEquipment(
    createEquipmentSchema.parse({
      designation: `Matériel LIT-14 ${suffix}`,
      reference: `${RUN}-${suffix}`.toUpperCase(),
      categoryId,
      status,
    }),
    adminId,
  );
  equipmentIds.push(equipment.id);
  return equipment;
}

beforeAll(async () => {
  const team = await prisma.team.create({ data: { name: `${RUN}-Équipe` } });
  const archivedTeam = await prisma.team.create({
    data: { name: `${RUN}-Équipe archivée`, isArchived: true },
  });
  teamId = team.id;
  archivedTeamId = archivedTeam.id;

  const user = (username: string, role: "ADMIN" | "MEMBER", isActive = true) =>
    prisma.user.create({
      data: {
        username: `${RUN}-${username}`,
        email: `${RUN}-${username}@test.local`,
        fullName: `Test LIT-14 ${username}`,
        passwordHash: "not-used",
        role,
        isActive,
        teamId: role === "MEMBER" ? teamId : undefined,
      },
    });

  adminId = (await user("admin", "ADMIN")).id;
  memberId = (await user("member", "MEMBER")).id;
  inactiveUserId = (await user("inactive", "MEMBER", false)).id;
  categoryId = (await prisma.category.create({ data: { name: `${RUN}-Catégorie` } })).id;
});

afterAll(async () => {
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { entityType: "Equipment", entityId: { in: equipmentIds } },
        { entityType: "Loan", entityId: { in: loanIds } },
      ],
    },
  });
  await prisma.loan.deleteMany({ where: { id: { in: loanIds } } });
  await prisma.equipment.deleteMany({ where: { id: { in: equipmentIds } } });
  await prisma.category.deleteMany({ where: { id: categoryId } });
  await prisma.user.deleteMany({ where: { id: { in: [adminId, memberId, inactiveUserId] } } });
  await prisma.team.deleteMany({ where: { id: { in: [teamId, archivedTeamId] } } });
  await prisma.$disconnect();
});

describe("LIT-14 — affectation durable", () => {
  it("affecte à un membre, journalise et empêche toute demande d'emprunt", async () => {
    const equipment = await makeEquipment("USER");

    const assigned = await assignEquipment(
      equipment.id,
      assignEquipmentSchema.parse({ userId: memberId }),
      adminId,
    );

    expect(assigned.status).toBe("ASSIGNED");
    expect(assigned.currentUserId).toBe(memberId);
    expect(assigned.currentUser?.fullName).toBe("Test LIT-14 member");
    expect(assigned.assignedTeamId).toBeNull();

    const trace = await prisma.auditLog.findFirst({
      where: { entityType: "Equipment", entityId: equipment.id, action: "EQUIPMENT_ASSIGN" },
    });
    expect(trace?.userId).toBe(adminId);
    expect(trace?.payload).toMatchObject({
      targetType: "user",
      assignedUserId: memberId,
      assignedUserName: "Test LIT-14 member",
    });

    const loanError = await apiError(
      requestLoan(
        { equipmentId: equipment.id, startDate: "2027-05-01", endDate: "2027-05-02" },
        memberId,
      ),
    );
    expect(loanError.status).toBe(409);
    expect(loanError.code).toBe("EQUIPMENT_NOT_LOANABLE");
  });

  it("affecte à une équipe, journalise et empêche toute demande d'emprunt", async () => {
    const equipment = await makeEquipment("TEAM");

    const assigned = await assignEquipment(
      equipment.id,
      assignEquipmentSchema.parse({ teamId }),
      adminId,
    );

    expect(assigned.status).toBe("ASSIGNED");
    expect(assigned.currentUserId).toBeNull();
    expect(assigned.assignedTeamId).toBe(teamId);
    expect(assigned.assignedTeam?.name).toBe(`${RUN}-Équipe`);

    const trace = await prisma.auditLog.findFirst({
      where: { entityType: "Equipment", entityId: equipment.id, action: "EQUIPMENT_ASSIGN" },
    });
    expect(trace?.payload).toMatchObject({
      targetType: "team",
      assignedTeamId: teamId,
      assignedTeamName: `${RUN}-Équipe`,
    });

    const loanError = await apiError(
      requestLoan(
        { equipmentId: equipment.id, startDate: "2027-05-01", endDate: "2027-05-02" },
        memberId,
      ),
    );
    expect(loanError.status).toBe(409);
    expect(loanError.code).toBe("EQUIPMENT_NOT_LOANABLE");
  });

  it("bascule proprement d'un membre à une équipe et reste idempotent sur le même détenteur", async () => {
    const equipment = await makeEquipment("SWAP");

    await assignEquipment(equipment.id, assignEquipmentSchema.parse({ userId: memberId }), adminId);
    await assignEquipment(equipment.id, assignEquipmentSchema.parse({ userId: memberId }), adminId);

    const swappedToTeam = await assignEquipment(
      equipment.id,
      assignEquipmentSchema.parse({ teamId }),
      adminId,
    );
    expect(swappedToTeam.currentUserId).toBeNull();
    expect(swappedToTeam.assignedTeamId).toBe(teamId);

    const swappedToUser = await assignEquipment(
      equipment.id,
      assignEquipmentSchema.parse({ userId: memberId }),
      adminId,
    );
    expect(swappedToUser.currentUserId).toBe(memberId);
    expect(swappedToUser.assignedTeamId).toBeNull();

    const traces = await prisma.auditLog.count({
      where: { entityType: "Equipment", entityId: equipment.id, action: "EQUIPMENT_ASSIGN" },
    });
    expect(traces).toBe(3);
  });

  it("retire l'affectation, journalise EQUIPMENT_UNASSIGN et rend l'emprunt à nouveau possible", async () => {
    const equipment = await makeEquipment("UNASSIGN");
    await assignEquipment(equipment.id, assignEquipmentSchema.parse({ teamId }), adminId);

    const released = await assignEquipment(
      equipment.id,
      assignEquipmentSchema.parse({ userId: null, teamId: null }),
      adminId,
    );
    expect(released.status).toBe("AVAILABLE");
    expect(released.currentUserId).toBeNull();
    expect(released.assignedTeamId).toBeNull();

    const trace = await prisma.auditLog.findFirst({
      where: { entityType: "Equipment", entityId: equipment.id, action: "EQUIPMENT_UNASSIGN" },
    });
    expect(trace?.payload).toMatchObject({
      previousTeamId: teamId,
      previousTeamName: `${RUN}-Équipe`,
    });

    const loan = await requestLoan(
      { equipmentId: equipment.id, startDate: "2027-06-01", endDate: "2027-06-02" },
      memberId,
    );
    loanIds.push(loan.id);
    expect(loan.status).toBe("PENDING");
  });

  it("refuse le retrait si le matériel n'est pas affecté", async () => {
    const equipment = await makeEquipment("NOT-ASSIGNED");
    const error = await apiError(
      assignEquipment(
        equipment.id,
        assignEquipmentSchema.parse({ userId: null, teamId: null }),
        adminId,
      ),
    );
    expect(error.status).toBe(409);
    expect(error.code).toBe("INVALID_TRANSITION");
  });

  it("refuse un compte désactivé, une équipe archivée, un matériel archivé, en panne ou emprunté", async () => {
    const equipment = await makeEquipment("GUARDS");

    const badUser = await apiError(
      assignEquipment(
        equipment.id,
        assignEquipmentSchema.parse({ userId: inactiveUserId }),
        adminId,
      ),
    );
    expect(badUser.status).toBe(422);
    expect(badUser.details?.[0]?.field).toBe("userId");

    const badTeam = await apiError(
      assignEquipment(
        equipment.id,
        assignEquipmentSchema.parse({ teamId: archivedTeamId }),
        adminId,
      ),
    );
    expect(badTeam.status).toBe(422);
    expect(badTeam.details?.[0]?.field).toBe("teamId");

    const loan = await requestLoan(
      { equipmentId: equipment.id, startDate: "2027-07-01", endDate: "2027-07-02" },
      memberId,
    );
    loanIds.push(loan.id);
    const onLoan = await apiError(
      assignEquipment(equipment.id, assignEquipmentSchema.parse({ userId: memberId }), adminId),
    );
    expect(onLoan.status).toBe(409);
    expect(onLoan.code).toBe("EQUIPMENT_ON_LOAN");

    const broken = await makeEquipment("BROKEN", "BROKEN");
    const brokenErr = await apiError(
      assignEquipment(broken.id, assignEquipmentSchema.parse({ userId: memberId }), adminId),
    );
    expect(brokenErr.status).toBe(409);
    expect(brokenErr.code).toBe("EQUIPMENT_NOT_ASSIGNABLE");

    const archived = await makeEquipment("ARCH");
    await archiveEquipment(archived.id, adminId);
    const archErr = await apiError(
      assignEquipment(archived.id, assignEquipmentSchema.parse({ userId: memberId }), adminId),
    );
    expect(archErr.status).toBe(409);

    const unknownErr = await apiError(
      assignEquipment(UNKNOWN_ID, assignEquipmentSchema.parse({ userId: memberId }), adminId),
    );
    expect(unknownErr.status).toBe(404);
  });

  it("permet de modifier les notes et de restaurer un matériel affecté à une équipe", async () => {
    const equipment = await makeEquipment("TEAM-RESTORE");
    await assignEquipment(equipment.id, assignEquipmentSchema.parse({ teamId }), adminId);

    const noted = await updateEquipment(
      equipment.id,
      updateEquipmentSchema.parse({ notes: "En salle B" }),
      adminId,
    );
    expect(noted.status).toBe("ASSIGNED");
    expect(noted.assignedTeamId).toBe(teamId);
    expect(noted.notes).toBe("En salle B");

    await archiveEquipment(equipment.id, adminId);
    const restored = await restoreEquipment(equipment.id, adminId);
    expect(restored.isArchived).toBe(false);
    expect(restored.status).toBe("ASSIGNED");
    expect(restored.assignedTeamId).toBe(teamId);
  });
});
