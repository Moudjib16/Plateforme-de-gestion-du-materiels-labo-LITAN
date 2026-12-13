import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { getComponent, recordMovement } from "@/lib/services/components";
import { recordMovementSchema } from "@/lib/validation/component";

type Context = { params: Promise<{ id: string }> };

async function session() {
  const current = await auth();
  if (!current) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  return current;
}

/** LIT-08 / LIT-09 : le journal du composant, et l'entrée ou la sortie qui le fait vivre. */
export const GET = handle(async (_request: Request, context: Context) => {
  const current = await session();
  requirePermission(current.user.role, "stock:read");
  const { id } = await context.params;
  const component = await getComponent(id);
  return Response.json({ items: component.movements, quantity: component.quantity });
});

export const POST = handle(async (request: Request, context: Context) => {
  const current = await session();
  requirePermission(current.user.role, "stock:write");
  const { id } = await context.params;
  const input = recordMovementSchema.parse(await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
  }));
  return Response.json(await recordMovement(id, input, current.user.id), { status: 201 });
});
