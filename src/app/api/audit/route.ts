import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/api";
import { ApiError, handle } from "@/lib/errors";
import { parsePagination } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";

export const GET = handle(async (request: Request) => {
  await requireUser("audit:read");
  const { searchParams } = new URL(request.url);
  const pagination = parsePagination(searchParams);

  const userId = searchParams.get("userId")?.trim() || undefined;
  const action = searchParams.get("action")?.trim() || undefined;
  const from = parseDate(searchParams.get("from"), false);
  const to = parseDate(searchParams.get("to"), true);

  const createdAt =
    from || to
      ? { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) }
      : undefined;

  const where: Prisma.AuditLogWhereInput = { userId, action, createdAt };

  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: { user: { select: { id: true, fullName: true, username: true } } },
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return Response.json({
    items,
    total,
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
});

/** `from`/`to` acceptent une date ISO ou `yyyy-mm-dd` (journée entière). */
function parseDate(value: string | null, endOfDay: boolean): Date | undefined {
  if (!value) return undefined;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`
    : value;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError("BAD_REQUEST", 400, "Date invalide.");
  }
  return date;
}
