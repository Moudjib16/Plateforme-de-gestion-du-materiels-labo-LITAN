import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { auditQuerySchema } from "@/lib/validation/audit";
import { listAuditFilterOptions, listAuditLogs } from "./audit";

/**
 * LIT-21 — journal filtrable par utilisateur, action et période, du plus
 * récent au plus ancien, non modifiable (aucune route d'écriture).
 */
const RUN = `j${Date.now().toString(36)}`;
const ACTION_A = `${RUN}_LOGIN`.toUpperCase();
const ACTION_B = `${RUN}_UPDATE`.toUpperCase();

let userId: string;
let otherId: string;

beforeAll(async () => {
  const user = await prisma.user.create({
    data: {
      username: `${RUN}-u1`,
      email: `${RUN}-u1@test.local`,
      fullName: "Utilisateur Journal 1",
      passwordHash: "not-used",
      role: "ADMIN",
    },
  });
  userId = user.id;
  const other = await prisma.user.create({
    data: {
      username: `${RUN}-u2`,
      email: `${RUN}-u2@test.local`,
      fullName: "Utilisateur Journal 2",
      passwordHash: "not-used",
      role: "MEMBER",
    },
  });
  otherId = other.id;

  await prisma.auditLog.createMany({
    data: [
      {
        userId,
        action: ACTION_A,
        entityType: "User",
        entityId: userId,
        createdAt: new Date("2026-12-01T08:00:00.000Z"),
      },
      {
        userId,
        action: ACTION_B,
        entityType: "Equipment",
        entityId: "eq1",
        createdAt: new Date("2026-12-03T10:00:00.000Z"),
      },
      {
        userId: otherId,
        action: ACTION_A,
        entityType: "User",
        entityId: otherId,
        createdAt: new Date("2026-12-05T12:00:00.000Z"),
      },
    ],
  });
});

afterAll(async () => {
  await prisma.auditLog.deleteMany({ where: { action: { in: [ACTION_A, ACTION_B] } } });
  await prisma.user.deleteMany({ where: { id: { in: [userId, otherId] } } });
  await prisma.$disconnect();
});

describe("LIT-21 — filtres et lecture du journal", () => {
  it("filtre par utilisateur et par action", async () => {
    const byUser = await listAuditLogs({ userId, action: ACTION_A });
    expect(byUser.items).toHaveLength(1);
    expect(byUser.items[0]?.action).toBe(ACTION_A);

    const byAction = await listAuditLogs({ action: ACTION_A });
    expect(byAction.items).toHaveLength(2);
  });

  it("filtre par période, bornes incluses, du plus récent au plus ancien", async () => {
    const result = await listAuditLogs({
      action: ACTION_A,
      from: "2026-12-03",
      to: "2026-12-05",
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.createdAt.toISOString()).toBe("2026-12-05T12:00:00.000Z");
  });

  it("pagine et renvoie le total", async () => {
    const page1 = await listAuditLogs({ action: ACTION_A, page: 1, pageSize: 1 });
    expect(page1.total).toBeGreaterThanOrEqual(2);
    expect(page1.items).toHaveLength(1);
  });

  it("expose les actions et comptes pour les filtres", async () => {
    const options = await listAuditFilterOptions();
    expect(options.actions).toContain(ACTION_A);
    expect(options.users.some((user) => user.id === userId)).toBe(true);
  });

  it("valide les paramètres de requête (période cohérente, action connue)", () => {
    expect(
      auditQuerySchema.safeParse({ from: "2026-12-10", to: "2026-12-01" }).success,
    ).toBe(false);
    expect(auditQuerySchema.safeParse({ action: "pas une action" }).success).toBe(false);
    expect(auditQuerySchema.safeParse({ action: "LOAN_APPROVE", page: "2" }).success).toBe(true);
  });
});
