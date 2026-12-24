import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parsePagination } from "@/lib/pagination";

const AUDIT_SELECT = {
  id: true,
  action: true,
  entityType: true,
  entityId: true,
  payload: true,
  ip: true,
  createdAt: true,
  user: { select: { id: true, fullName: true, username: true } },
} as const;

export type AuditFilters = {
  userId?: string;
  action?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
};

const dayStart = (date: string) => new Date(`${date}T00:00:00.000Z`);
const dayAfter = (date: string) => new Date(dayStart(date).getTime() + 24 * 60 * 60 * 1000);

/**
 * LIT-21 : lecture seule du journal, du plus récent au plus ancien.
 * La période est interprétée en jours UTC, bornes incluses.
 */
export async function listAuditLogs(filters: AuditFilters = {}) {
  const params = new URLSearchParams();
  if (filters.page) params.set("page", String(filters.page));
  if (filters.pageSize) params.set("pageSize", String(filters.pageSize));
  const pagination = parsePagination(params);

  const where: Prisma.AuditLogWhereInput = {};
  if (filters.userId) where.userId = filters.userId;
  if (filters.action) where.action = filters.action;
  if (filters.from || filters.to) {
    where.createdAt = {
      ...(filters.from ? { gte: dayStart(filters.from) } : {}),
      ...(filters.to ? { lt: dayAfter(filters.to) } : {}),
    };
  }

  const [items, total] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: pagination.skip,
      take: pagination.take,
      select: AUDIT_SELECT,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return { items, total, page: pagination.page, pageSize: pagination.pageSize };
}

/** Actions réellement présentes et comptes, pour alimenter les filtres. */
export async function listAuditFilterOptions() {
  const [actionRows, users] = await Promise.all([
    prisma.auditLog.findMany({
      distinct: ["action"],
      orderBy: { action: "asc" },
      select: { action: true },
    }),
    prisma.user.findMany({
      orderBy: [{ fullName: "asc" }, { username: "asc" }],
      select: { id: true, fullName: true, username: true },
    }),
  ]);
  return { actions: actionRows.map((row) => row.action), users };
}
