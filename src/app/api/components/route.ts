import type { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/api";
import { audit } from "@/lib/audit";
import { ApiError, handle } from "@/lib/errors";
import { parsePagination } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import { createComponentSchema } from "@/lib/validation/stock";

export const dynamic = "force-dynamic";

export const GET = handle(async (request: NextRequest) => {
  await requireUser("stock:read");

  const { searchParams } = request.nextUrl;
  const { page, pageSize, skip, take } = parsePagination(searchParams);
  const search = searchParams.get("search")?.trim() ?? "";
  const low = searchParams.get("low") === "1";

  const where: Prisma.ComponentWhereInput = {};
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { type: { contains: search, mode: "insensitive" } },
    ];
  }
  if (low) where.quantity = { lte: prisma.component.fields.minThreshold };

  const [items, total] = await Promise.all([
    prisma.component.findMany({
      where,
      include: { location: { select: { id: true, name: true } } },
      orderBy: { name: "asc" },
      skip,
      take,
    }),
    prisma.component.count({ where }),
  ]);

  return Response.json({ items, total, page, pageSize });
});

export const POST = handle(async (request: NextRequest) => {
  const session = await requireUser("stock:write");
  const body = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Corps JSON invalide.");
  });
  const input = createComponentSchema.parse(body);

  const component = await prisma.$transaction(async (tx) => {
    const created = await tx.component.create({
      data: {
        name: input.name,
        type: input.type,
        quantity: input.quantity,
        minThreshold: input.minThreshold,
        locationId: input.locationId ?? null,
      },
      include: { location: { select: { id: true, name: true } } },
    });

    // Stock initial : une entrée datée, sauf création à zéro (quantité > 0 exigée pour un mouvement).
    if (input.quantity > 0) {
      await tx.stockMovement.create({
        data: {
          componentId: created.id,
          type: "IN",
          quantity: input.quantity,
          userId: session.user.id,
          note: "Stock initial",
        },
      });
    }

    await audit(tx, {
      userId: session.user.id,
      action: "COMPONENT_CREATE",
      entityType: "Component",
      entityId: created.id,
      payload: {
        name: input.name,
        type: input.type,
        quantity: input.quantity,
        minThreshold: input.minThreshold,
      },
    });

    return created;
  });

  return Response.json(component, { status: 201 });
});
