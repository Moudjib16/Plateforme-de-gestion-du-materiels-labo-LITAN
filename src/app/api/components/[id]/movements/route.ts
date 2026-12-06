import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/api";
import { ApiError, handle } from "@/lib/errors";
import { parsePagination } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import { applyMovement } from "@/lib/services/stock";
import { movementInputSchema } from "@/lib/validation/stock";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const GET = handle(async (request: NextRequest, { params }: Context) => {
  await requireUser("stock:read");
  const { id } = await params;

  const exists = await prisma.component.findUnique({ where: { id }, select: { id: true } });
  if (!exists) throw new ApiError("NOT_FOUND", 404, "Composant introuvable.");

  const { page, pageSize, skip, take } = parsePagination(request.nextUrl.searchParams);
  const where = { componentId: id };
  const [items, total] = await Promise.all([
    prisma.stockMovement.findMany({
      where,
      orderBy: { date: "desc" },
      skip,
      take,
      include: { user: { select: { id: true, username: true, fullName: true } } },
    }),
    prisma.stockMovement.count({ where }),
  ]);

  return Response.json({ items, total, page, pageSize });
});

export const POST = handle(async (request: NextRequest, { params }: Context) => {
  const session = await requireUser("stock:write");
  const { id } = await params;
  const body = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Corps JSON invalide.");
  });
  const input = movementInputSchema.parse(body);

  const { movement } = await prisma.$transaction((tx) =>
    applyMovement(tx, { componentId: id, ...input, userId: session.user.id }),
  );

  return Response.json(movement, { status: 201 });
});
