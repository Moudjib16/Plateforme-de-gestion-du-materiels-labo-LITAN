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
      const supplier = await tx.supplier.delete({ where: { id } });
      await audit(tx, {
        userId: session.user.id,
        action: "SUPPLIER_DELETE",
        entityType: "Supplier",
        entityId: id,
        payload: { name: supplier.name },
      });
    });
  } catch (error) {
    const code = (error as { code?: unknown })?.code;
    if (code === "P2025") throw new ApiError("NOT_FOUND", 404, "Fournisseur introuvable.");
    if (code === "P2003") {
      throw new ApiError(
        "SUPPLIER_IN_USE",
        409,
        "Ce fournisseur est utilisé par du matériel : suppression impossible.",
      );
    }
    throw error;
  }

  return new Response(null, { status: 204 });
});
