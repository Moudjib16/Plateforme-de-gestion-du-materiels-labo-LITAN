import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/api";
import { audit } from "@/lib/audit";
import { ApiError, handle } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { updateComponentSchema } from "@/lib/validation/stock";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const PATCH = handle(async (request: NextRequest, { params }: Context) => {
  const session = await requireUser("stock:write");
  const { id } = await params;
  const body = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Corps JSON invalide.");
  });
  const input = updateComponentSchema.parse(body);

  const existing = await prisma.component.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw new ApiError("NOT_FOUND", 404, "Composant introuvable.");

  const component = await prisma.$transaction(async (tx) => {
    const updated = await tx.component.update({
      where: { id },
      data: input,
      include: { location: { select: { id: true, name: true } } },
    });

    await audit(tx, {
      userId: session.user.id,
      action: "COMPONENT_UPDATE",
      entityType: "Component",
      entityId: id,
      payload: input,
    });

    return updated;
  });

  return Response.json(component);
});
