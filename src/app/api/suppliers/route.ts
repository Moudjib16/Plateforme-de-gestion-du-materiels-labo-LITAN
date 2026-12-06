import { requireUser } from "@/lib/api";
import { audit } from "@/lib/audit";
import { ApiError, handle } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { createSupplierSchema } from "@/lib/validation/referentials";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireUser("equipment:read");

  const items = await prisma.supplier.findMany({
    where: { isArchived: false },
    orderBy: { name: "asc" },
    select: { id: true, name: true, contact: true },
  });

  return Response.json({ items });
});

export const POST = handle(async (request: Request) => {
  const session = await requireUser("equipment:write");

  const body = await request.json().catch(() => null);
  if (body === null) throw new ApiError("BAD_REQUEST", 400, "Corps JSON invalide.");
  const input = createSupplierSchema.parse(body);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.create({ data: input });
      await audit(tx, {
        userId: session.user.id,
        action: "SUPPLIER_CREATE",
        entityType: "Supplier",
        entityId: supplier.id,
        payload: { name: supplier.name },
      });
      return supplier;
    });

    return Response.json(created, { status: 201 });
  } catch (error) {
    if ((error as { code?: unknown })?.code === "P2002") {
      throw new ApiError("DUPLICATE_NAME", 409, "Ce fournisseur existe déjà.");
    }
    throw error;
  }
});
