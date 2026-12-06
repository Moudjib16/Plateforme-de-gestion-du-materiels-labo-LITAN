import { requireUser } from "@/lib/api";
import { audit } from "@/lib/audit";
import { ApiError, handle } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const DELETE = handle(async (_request: Request, context: Context) => {
  const session = await requireUser("equipment:write");

  const { id } = await context.params;

  try {
    await prisma.$transaction(async (tx) => {
      const location = await tx.location.delete({ where: { id } });
      await audit(tx, {
        userId: session.user.id,
        action: "LOCATION_DELETE",
        entityType: "Location",
        entityId: id,
        payload: { name: location.name },
      });
    });
  } catch (error) {
    const code = (error as { code?: unknown })?.code;
    if (code === "P2025") throw new ApiError("NOT_FOUND", 404, "Emplacement introuvable.");
    if (code === "P2003") {
      throw new ApiError(
        "LOCATION_IN_USE",
        409,
        "Cet emplacement est utilisé par du matériel ou du stock : suppression impossible.",
      );
    }
    throw error;
  }

  return new Response(null, { status: 204 });
});
