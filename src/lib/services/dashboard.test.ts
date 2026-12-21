import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  IN_PROGRESS_LOAN,
  LOW_STOCK_WHERE,
  OPEN_BREAKDOWNS_WHERE,
  OPEN_REQUESTS_WHERE,
  dashboardCounts,
} from "./dashboard";

/**
 * LIT-22 — « Chaque compteur ouvre la liste filtrée correspondante ».
 * Un compteur ne vaut que si la liste filtrée qu'il ouvre affiche le même nombre.
 * Le test recompte donc chaque liste avec la condition que la page applique.
 */
const RUN = `d${Date.now().toString(36)}`;

let actorId: string;
let categoryId: string;
let equipmentId: string;

beforeAll(async () => {
  const actor = await prisma.user.create({
    data: {
      username: `${RUN}-actor`,
      email: `${RUN}-actor@test.local`,
      fullName: "Test LIT-22",
      passwordHash: "not-used",
      role: "ADMIN",
    },
  });
  actorId = actor.id;

  const category = await prisma.category.create({ data: { name: `${RUN}-Catégorie` } });
  categoryId = category.id;

  const equipment = await prisma.equipment.create({
    data: { designation: `${RUN}-Oscilloscope`, reference: `${RUN}-REF`, categoryId, status: "BROKEN" },
  });
  equipmentId = equipment.id;

  await prisma.loan.create({
    data: {
      equipmentId,
      requesterId: actorId,
      startDate: new Date(),
      endDate: new Date(Date.now() + 86_400_000),
      status: "APPROVED",
    },
  });

  await prisma.component.create({
    data: { name: `${RUN}-Stock bas`, type: "Consommable", quantity: 2, minThreshold: 5 },
  });
  await prisma.component.create({
    data: { name: `${RUN}-Stock haut`, type: "Consommable", quantity: 9, minThreshold: 5 },
  });

  await prisma.request.create({
    data: {
      requesterId: actorId,
      type: "REPLENISHMENT",
      itemLabel: `${RUN}-Demande`,
      justification: "Test",
      quantity: 1,
      status: "PENDING",
    },
  });

  await prisma.intervention.create({
    data: { equipmentId, type: "CORRECTIVE", status: "OPEN" },
  });
});

afterAll(async () => {
  await prisma.intervention.deleteMany({ where: { equipmentId } });
  await prisma.loan.deleteMany({ where: { equipmentId } });
  await prisma.request.deleteMany({ where: { itemLabel: { startsWith: RUN } } });
  await prisma.component.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.equipment.deleteMany({ where: { reference: { startsWith: RUN } } });
  await prisma.category.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.user.deleteMany({ where: { username: { startsWith: RUN } } });
});

describe("LIT-22 — compteurs du tableau de bord", () => {
  it("chaque compteur annonce le nombre exact de la liste qu'il ouvre", async () => {
    const dashboard = await dashboardCounts();

    for (const counter of dashboard.equipmentByStatus) {
      const status = counter.href.split("status=")[1];
      expect(counter.href).toBe(`/catalogue?status=${status}`);
      const inList = await prisma.equipment.count({
        where: { isArchived: false, status: status as never },
      });
      expect(counter.count).toBe(inList);
    }

    const loansInList = await prisma.loan.count({ where: IN_PROGRESS_LOAN });
    expect(dashboard.loansInProgress.count).toBe(loansInList);
    expect(dashboard.loansInProgress.href).toBe("/emprunts?statut=en-cours");

    const lowInList = await prisma.component.count({ where: LOW_STOCK_WHERE });
    expect(dashboard.lowStock.count).toBe(lowInList);
    expect(dashboard.lowStock.href).toBe("/composants?faible=1");

    const requestsInList = await prisma.request.count({ where: OPEN_REQUESTS_WHERE });
    expect(dashboard.openRequests.count).toBe(requestsInList);
    expect(dashboard.openRequests.href).toBe("/demandes?ouvertes=1");

    const breakdownsInList = await prisma.intervention.count({ where: OPEN_BREAKDOWNS_WHERE });
    expect(dashboard.openBreakdowns.count).toBe(breakdownsInList);
    expect(dashboard.openBreakdowns.href).toBe("/maintenance?statut=ouvertes");
  });

  it("les filtres ne comptent que ce qu'ils annoncent", async () => {
    const dashboard = await dashboardCounts();

    // Le matériel en panne est bien dans la case BROKEN, et pas dans AVAILABLE.
    const broken = dashboard.equipmentByStatus.find((counter) => counter.key === "BROKEN");
    expect(broken?.count).toBeGreaterThanOrEqual(1);
    const available = dashboard.equipmentByStatus.find((counter) => counter.key === "AVAILABLE");
    expect(available?.count).toBe(await prisma.equipment.count({ where: { isArchived: false, status: "AVAILABLE" } }));

    // Un composant au-dessus du seuil n'est pas compté comme stock faible.
    const lowStock = await prisma.component.findMany({ where: LOW_STOCK_WHERE, select: { quantity: true, minThreshold: true } });
    expect(lowStock.every((row) => row.quantity <= row.minThreshold)).toBe(true);
    expect(lowStock.some((row) => row.quantity > row.minThreshold)).toBe(false);
  });

  it("aucun statut du catalogue n'est oublié ni dupliqué", async () => {
    const dashboard = await dashboardCounts();
    const keys = dashboard.equipmentByStatus.map((counter) => counter.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(["AVAILABLE", "LOANED", "ASSIGNED", "MAINTENANCE", "BROKEN"]);
  });
});
