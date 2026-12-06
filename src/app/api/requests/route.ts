import { requireUser } from "@/lib/api";
import { ApiError, handle } from "@/lib/errors";
import { parsePagination } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import { clientIp } from "@/lib/rate-limit";
import { can } from "@/lib/rbac";
import { createRequest } from "@/lib/services/requests";
import { createRequestSchema } from "@/lib/validation/request";

export const GET = handle(async (request: Request) => {
  const session = await requireUser("request:create");
  const { searchParams } = new URL(request.url);
  const pagination = parsePagination(searchParams);

  // request:transition est portée par ADMIN et TEAM_LEAD : eux voient tout,
  // les autres rôles ne voient que leurs propres demandes.
  const seesAll = can(session.user.role, "request:transition");
  const where = seesAll ? {} : { requesterId: session.user.id };

  const [items, total] = await Promise.all([
    prisma.request.findMany({
      where,
      include: {
        requester: { select: { id: true, fullName: true } },
        component: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.request.count({ where }),
  ]);

  return Response.json({
    items,
    total,
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
});

export const POST = handle(async (request: Request) => {
  const session = await requireUser("request:create");
  const body = await request.json().catch(() => null);
  if (body === null) throw new ApiError("BAD_REQUEST", 400, "Corps JSON invalide.");

  const input = createRequestSchema.parse(body);
  const created = await createRequest(session.user.id, input, clientIp(request.headers));
  return Response.json(created, { status: 201 });
});
