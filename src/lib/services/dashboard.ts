import type { EquipmentStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { CATALOGUE_STATUSES } from "@/lib/validation/equipment";

/**
 * LIT-22 : chaque compteur du tableau de bord ouvre la liste filtrée correspondante.
 * Pour que le nombre affiché et la liste ne puissent pas diverger, les deux
 * côtés lisent la même condition, exportée ici : le compteur la compte, la page
 * de liste l'applique à partir de son paramètre d'URL.
 */

export type Counter = { key: string; count: number; href: string };

/** Un emprunt « en cours » est un emprunt validé et pas encore rendu. */
export const IN_PROGRESS_LOAN: Prisma.LoanWhereInput = { status: "APPROVED" };

export const LOW_STOCK_PARAM = "faible";
export const LOW_STOCK_WHERE: Prisma.ComponentWhereInput = {
  quantity: { lte: prisma.component.fields.minThreshold },
};

/** Demandes ouvertes : pas encore livrées, pas refusées. */
export const OPEN_REQUESTS_PARAM = "ouvertes";
export const OPEN_REQUEST_STATUSES = ["PENDING", "IN_PROGRESS", "APPROVED"] as const;
export const OPEN_REQUESTS_WHERE: Prisma.RequestWhereInput = {
  status: { in: [...OPEN_REQUEST_STATUSES] },
};

/** Pannes : interventions correctives encore ouvertes. */
export const OPEN_BREAKDOWNS_WHERE: Prisma.InterventionWhereInput = {
  type: "CORRECTIVE",
  status: "OPEN",
};

export const LOANS_IN_PROGRESS_HREF = "/emprunts?statut=en-cours";
export const OPEN_REQUESTS_HREF = `/demandes?${OPEN_REQUESTS_PARAM}=1`;
export const OPEN_BREAKDOWNS_HREF = "/maintenance?statut=ouvertes";
export const LOW_STOCK_HREF = `/composants?${LOW_STOCK_PARAM}=1`;

export type Dashboard = {
  equipmentByStatus: Counter[];
  loansInProgress: Counter;
  lowStock: Counter;
  openRequests: Counter;
  openBreakdowns: Counter;
};

export async function dashboardCounts(): Promise<Dashboard> {
  const [byStatus, loansInProgress, lowStock, openRequests, openBreakdowns] = await Promise.all([
    prisma.equipment.groupBy({
      by: ["status"],
      where: { status: { in: [...CATALOGUE_STATUSES] } },
      _count: { _all: true },
    }),
    prisma.loan.count({ where: IN_PROGRESS_LOAN }),
    prisma.component.count({ where: LOW_STOCK_WHERE }),
    prisma.request.count({ where: OPEN_REQUESTS_WHERE }),
    prisma.intervention.count({ where: OPEN_BREAKDOWNS_WHERE }),
  ]);

  const counts = new Map<EquipmentStatus, number>(byStatus.map((row) => [row.status, row._count._all]));

  return {
    equipmentByStatus: CATALOGUE_STATUSES.map((status) => ({
      key: status,
      count: counts.get(status) ?? 0,
      href: `/catalogue?status=${status}`,
    })),
    loansInProgress: { key: "loansInProgress", count: loansInProgress, href: LOANS_IN_PROGRESS_HREF },
    lowStock: { key: "lowStock", count: lowStock, href: LOW_STOCK_HREF },
    openRequests: { key: "openRequests", count: openRequests, href: OPEN_REQUESTS_HREF },
    openBreakdowns: { key: "openBreakdowns", count: openBreakdowns, href: OPEN_BREAKDOWNS_HREF },
  };
}
