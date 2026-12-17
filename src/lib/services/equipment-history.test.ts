import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import {
  archiveEquipment,
  createEquipment,
  restoreEquipment,
  updateEquipment,
} from "./equipment";
import { listEquipmentHistory } from "./equipment-history";
import { approveLoan, requestLoan, returnLoan } from "./loans";

/**
 * LIT-13 — historique d'un matériel : liste du plus récent au plus ancien
 * (date, action, personne), non modifiable et consultable même après archivage.
 */
const RUN = `h${Date.now().toString(36)}`;
const UNKNOWN_ID = "clx0000000000000000000000";

let adminId: string;
let memberId: string;
let categoryId: string;
let teamId: string;
const equipmentIds: string[] = [];
const loanIds: string[] = [];

const pause = () => new Promise((resolve) => setTimeout(resolve, 10));

async function apiError(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

beforeAll(async () => {
  const team = await prisma.team.create({ data: { name: `${RUN}-Équipe` } });
  teamId = team.id;

  const admin = await prisma.user.create({
    data: {
      username: `${RUN}-admin`,
      email: `${RUN}-admin@test.local`,
      fullName: "Admin Historique",
      passwordHash: "not-used",
      role: "ADMIN",
    },
  });
  adminId = admin.id;

  const member = await prisma.user.create({
    data: {
      username: `${RUN}-membre`,
      email: `${RUN}-membre@test.local`,
      fullName: "Membre Historique",
      passwordHash: "not-used",
      role: "MEMBER",
      teamId,
    },
  });
  memberId = member.id;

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
  await prisma.user.deleteMany({ where: { id: { in: [adminId, memberId] } } });
  await prisma.team.deleteMany({ where: { id: teamId } });
  await prisma.$disconnect();
});

describe("LIT-13 — listEquipmentHistory", () => {
  it("rassemble création, modification, emprunts, affectation et archivage du plus récent au plus ancien", async () => {
    const equipment = await createEquipment(
      {
        designation: "Analyseur logique",
        reference: `${RUN}-HIST-001`.toUpperCase(),
        categoryId,
        status: "AVAILABLE",
      },
      adminId,
    );
    equipmentIds.push(equipment.id);
    await pause();

    await updateEquipment(equipment.id, { notes: "Vérifié" }, adminId);
    await pause();

    const loan = await requestLoan(
      { equipmentId: equipment.id, startDate: "2027-04-01", endDate: "2027-04-03" },
      memberId,
    );
    loanIds.push(loan.id);
    await pause();

    await approveLoan(loan.id, adminId);
    await pause();

    await returnLoan(loan.id, "GOOD", adminId);
    await pause();

    await prisma.auditLog.create({
      data: {
        userId: adminId,
        action: "EQUIPMENT_ASSIGN",
        entityType: "Equipment",
        entityId: equipment.id,
        payload: {
          reference: equipment.reference,
          targetType: "team",
          assignedTeamId: teamId,
        },
        ip: "127.0.0.1",
      },
    });
    await pause();

    await archiveEquipment(equipment.id, adminId);
    await pause();

    await restoreEquipment(equipment.id, adminId);

    const { items, total } = await listEquipmentHistory(equipment.id, {
      page: 1,
      pageSize: 20,
      skip: 0,
      take: 20,
    });

    expect(total).toBe(8);
    expect(items.map((item) => item.action)).toEqual([
      "EQUIPMENT_RESTORE",
      "EQUIPMENT_ARCHIVE",
      "EQUIPMENT_ASSIGN",
      "LOAN_RETURN",
      "LOAN_APPROVE",
      "LOAN_REQUEST",
      "EQUIPMENT_UPDATE",
      "EQUIPMENT_CREATE",
    ]);

    for (let i = 0; i < items.length - 1; i++) {
      expect(Date.parse(items[i].createdAt)).toBeGreaterThanOrEqual(
        Date.parse(items[i + 1].createdAt),
      );
    }

    const requestEntry = items.find((item) => item.action === "LOAN_REQUEST");
    expect(requestEntry?.actor).toEqual({ id: memberId, fullName: "Membre Historique" });
    expect(requestEntry?.target).toEqual({
      kind: "user",
      id: memberId,
      name: "Membre Historique",
    });

    const assignEntry = items.find((item) => item.action === "EQUIPMENT_ASSIGN");
    expect(assignEntry?.target).toEqual({ kind: "team", id: teamId, name: `${RUN}-Équipe` });
    expect(assignEntry?.details).not.toHaveProperty("ip");
  });

  it("reste consultable sur un matériel archivé", async () => {
    const equipment = await createEquipment(
      {
        designation: "Matériel archivé",
        reference: `${RUN}-HIST-ARCH`.toUpperCase(),
        categoryId,
        status: "AVAILABLE",
      },
      adminId,
    );
    equipmentIds.push(equipment.id);
    await pause();
    await archiveEquipment(equipment.id, adminId);

    const { items, total } = await listEquipmentHistory(equipment.id, {
      page: 1,
      pageSize: 20,
      skip: 0,
      take: 20,
    });
    expect(total).toBe(2);
    expect(items[0].action).toBe("EQUIPMENT_ARCHIVE");
    expect(items[1].action).toBe("EQUIPMENT_CREATE");
  });

  it("pagine les résultats et n'inclut pas les événements d'un autre matériel", async () => {
    const first = await createEquipment(
      {
        designation: "Matériel A",
        reference: `${RUN}-HIST-A`.toUpperCase(),
        categoryId,
        status: "AVAILABLE",
      },
      adminId,
    );
    const second = await createEquipment(
      {
        designation: "Matériel B",
        reference: `${RUN}-HIST-B`.toUpperCase(),
        categoryId,
        status: "AVAILABLE",
      },
      adminId,
    );
    equipmentIds.push(first.id, second.id);
    await pause();
    await updateEquipment(first.id, { notes: "Un" }, adminId);
    await pause();
    await updateEquipment(first.id, { notes: "Deux" }, adminId);
    await pause();
    await updateEquipment(second.id, { notes: "Autre matériel" }, adminId);

    const page1 = await listEquipmentHistory(first.id, {
      page: 1,
      pageSize: 2,
      skip: 0,
      take: 2,
    });
    const page2 = await listEquipmentHistory(first.id, {
      page: 2,
      pageSize: 2,
      skip: 2,
      take: 2,
    });

    expect(page1.total).toBe(3);
    expect(page1.items).toHaveLength(2);
    expect(page2.items).toHaveLength(1);
    expect(page2.items[0].action).toBe("EQUIPMENT_CREATE");
  });

  it("404 sur un identifiant inconnu", async () => {
    const error = await apiError(
      listEquipmentHistory(UNKNOWN_ID, { page: 1, pageSize: 20, skip: 0, take: 20 }),
    );
    expect(error.status).toBe(404);
  });
});
