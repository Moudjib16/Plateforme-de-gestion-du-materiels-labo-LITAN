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
      const category = await tx.category.delete({ where: { id } });
      await audit(tx, {
        userId: session.user.id,
        action: "CATEGORY_DELETE",
        entityType: "Category",
        entityId: id,
        payload: { name: category.name },
      });
    });
  } catch (error) {
    const code = (error as { code?: unknown })?.code;
    if (code === "P2025") throw new ApiError("NOT_FOUND", 404, "Catégorie introuvable.");
    if (code === "P2003") {
      throw new ApiError(
        "CATEGORY_IN_USE",
        409,
        "Cette catégorie est utilisée par du matériel : suppression impossible.",
      );
    }
    throw error;
  }

  return new Response(null, { status: 204 });
});
