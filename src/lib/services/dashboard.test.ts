import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { parsePagination } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import { equipmentFiltersSchema } from "@/lib/validation/equipment";
import { listComponents } from "./components";
import { dashboardCounts } from "./dashboard";
import { listCatalogue } from "./equipment";
import { listLoansInProgress } from "./loans";
import { listInterventions } from "./maintenance-admin";
import { listRequestsToAdvance } from "./requests";

/**
 * LIT-22 — « Chaque compteur ouvre la liste filtrée correspondante ».
 * Un compteur ne vaut que si la liste filtrée qu'il ouvre affiche le même nombre.
 * Le test appelle donc les requêtes des pages elles-mêmes, jamais les conditions
 * du compteur, avec des données pièges (préventive ouverte, emprunt en attente…).
 */

/** Plus que l'ancienne limite de 50 lignes : une liste tronquée doit faire échouer le test. */
const BREAKDOWNS = 51;

/**
 * Les autres fichiers de test écrivent dans la même base en parallèle : on relit
 * compteur et liste jusqu'à un instant stable. Un vrai écart, lui, ne disparaît pas.
 */
const settled = (check: () => Promise<void>) => vi.waitFor(check, { timeout: 4000, interval: 50 });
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

  await prisma.loan.createMany({
    data: (["APPROVED", "PENDING", "RETURNED"] as const).map((status) => ({
      equipmentId,
      requesterId: actorId,
      startDate: new Date(),
      endDate: new Date(Date.now() + 86_400_000),
      status,
    })),
  });

  await prisma.component.create({
    data: { name: `${RUN}-Stock bas`, type: "Consommable", quantity: 2, minThreshold: 5 },
  });
  await prisma.component.create({
    data: { name: `${RUN}-Stock haut`, type: "Consommable", quantity: 9, minThreshold: 5 },
  });

  await prisma.request.createMany({
    data: (["PENDING", "IN_PROGRESS", "APPROVED", "DELIVERED", "REJECTED"] as const).map((status) => ({
      requesterId: actorId,
      type: "REPLENISHMENT" as const,
      itemLabel: `${RUN}-Demande ${status}`,
      justification: "Test",
      quantity: 1,
      status,
    })),
  });

  await prisma.intervention.createMany({
    data: [
      ...Array.from({ length: BREAKDOWNS }, () => ({
        equipmentId,
        type: "CORRECTIVE" as const,
        status: "OPEN" as const,
      })),
      { equipmentId, type: "PREVENTIVE", status: "OPEN" },
      { equipmentId, type: "CORRECTIVE", status: "CLOSED" },
    ],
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
  it.each(["AVAILABLE", "LOANED", "ASSIGNED", "MAINTENANCE", "BROKEN"])(
    "matériel %s : le compteur égale le total du catalogue filtré",
    async (status) => {
      await settled(async () => {
        const counter = (await dashboardCounts()).equipmentByStatus.find(({ key }) => key === status)!;
        expect(counter.href).toBe(`/catalogue?status=${status}`);
        // Même chemin que la page : paramètres d'URL → schéma Zod → listCatalogue.
        const params = new URL(counter.href, "http://litan.test").searchParams;
        const filters = equipmentFiltersSchema.parse(Object.fromEntries(params));
        const { total } = await listCatalogue(parsePagination(params), filters);
        expect(counter.count).toBe(total);
      });
    },
  );

  it("emprunts en cours : le compteur égale la liste à retourner", async () => {
    await settled(async () => {
      const { loansInProgress } = await dashboardCounts();
      const list = await listLoansInProgress();
      expect(loansInProgress.href).toBe("/emprunts?statut=en-cours");
      expect(loansInProgress.count).toBe(list.length);
      expect(list.filter((loan) => loan.equipmentId === equipmentId).map((loan) => loan.status)).toEqual(["APPROVED"]);
    });
  });

  it("stocks faibles : le compteur égale les composants signalés faibles", async () => {
    await settled(async () => {
      const { lowStock } = await dashboardCounts();
      const list = (await listComponents()).filter((row) => row.isLowStock);
      expect(lowStock.href).toBe("/composants?faible=1");
      expect(lowStock.count).toBe(list.length);
      expect(list.filter((row) => row.name.startsWith(RUN)).map((row) => row.name)).toEqual([`${RUN}-Stock bas`]);
    });
  });

  it("demandes ouvertes : le compteur égale la liste des demandes à faire avancer", async () => {
    await settled(async () => {
      const { openRequests } = await dashboardCounts();
      const list = await listRequestsToAdvance(actorId);
      expect(openRequests.href).toBe("/demandes?ouvertes=1");
      expect(openRequests.count).toBe(list.length);
      expect(list.filter((row) => row.requesterId === actorId).map((row) => row.status).sort()).toEqual([
        "APPROVED",
        "IN_PROGRESS",
        "PENDING",
      ]);
    });
  });

  it("pannes ouvertes : une préventive ouverte n'est ni comptée ni listée, rien n'est tronqué", async () => {
    await settled(async () => {
      const { openBreakdowns } = await dashboardCounts();
      const list = await listInterventions("OPEN_BREAKDOWNS");
      expect(openBreakdowns.href).toBe("/maintenance?statut=ouvertes");
      expect(openBreakdowns.count).toBe(list.length);
      const mine = list.filter((row) => row.equipmentId === equipmentId);
      expect(mine).toHaveLength(BREAKDOWNS);
      expect(mine.every((row) => row.type === "CORRECTIVE")).toBe(true);
    });
  });

  it("la page maintenance sans filtre montre toujours les préventives ouvertes", async () => {
    const mine = (await listInterventions("OPEN")).filter((row) => row.equipmentId === equipmentId);
    expect(mine).toHaveLength(BREAKDOWNS + 1);
  });

  it("aucun statut du catalogue n'est oublié ni dupliqué", async () => {
    const dashboard = await dashboardCounts();
    const keys = dashboard.equipmentByStatus.map((counter) => counter.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(["AVAILABLE", "LOANED", "ASSIGNED", "MAINTENANCE", "BROKEN"]);
  });
});
