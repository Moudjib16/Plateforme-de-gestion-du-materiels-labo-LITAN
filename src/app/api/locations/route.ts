import { requireUser } from "@/lib/api";
import { audit } from "@/lib/audit";
import { ApiError, handle } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { createLocationSchema } from "@/lib/validation/referentials";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireUser("equipment:read");

  const items = await prisma.location.findMany({
    where: { isArchived: false },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return Response.json({ items });
});

export const POST = handle(async (request: Request) => {
  const session = await requireUser("equipment:write");

  const body = await request.json().catch(() => null);
  if (body === null) throw new ApiError("BAD_REQUEST", 400, "Corps JSON invalide.");
  const input = createLocationSchema.parse(body);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const location = await tx.location.create({ data: input });
      await audit(tx, {
        userId: session.user.id,
        action: "LOCATION_CREATE",
        entityType: "Location",
        entityId: location.id,
        payload: { name: location.name },
      });
      return location;
    });

    return Response.json(created, { status: 201 });
  } catch (error) {
    throw mapWriteError(error);
  }
});

function mapWriteError(error: unknown): unknown {
  if ((error as { code?: unknown })?.code === "P2002") {
    return new ApiError("DUPLICATE_NAME", 409, "Cet emplacement existe déjà.");
  }
  return error;
}
