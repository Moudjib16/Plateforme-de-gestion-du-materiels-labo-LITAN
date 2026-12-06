import { requireUser } from "@/lib/api";
import { audit } from "@/lib/audit";
import { ApiError, handle } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { createCategorySchema } from "@/lib/validation/referentials";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireUser("equipment:read");

  const items = await prisma.category.findMany({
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
  const input = createCategorySchema.parse(body);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const category = await tx.category.create({ data: input });
      await audit(tx, {
        userId: session.user.id,
        action: "CATEGORY_CREATE",
        entityType: "Category",
        entityId: category.id,
        payload: { name: category.name },
      });
      return category;
    });

    return Response.json(created, { status: 201 });
  } catch (error) {
    throw mapWriteError(error);
  }
});

function mapWriteError(error: unknown): unknown {
  if ((error as { code?: unknown })?.code === "P2002") {
    return new ApiError("DUPLICATE_NAME", 409, "Cette catégorie existe déjà.");
  }
  return error;
}
