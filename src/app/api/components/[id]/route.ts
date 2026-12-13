import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { deleteComponent, getComponent, updateComponent } from "@/lib/services/components";
import { updateComponentSchema } from "@/lib/validation/component";

type Context = { params: Promise<{ id: string }> };

async function session() {
  const current = await auth();
  if (!current) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  return current;
}

export const GET = handle(async (_request: Request, context: Context) => {
  const current = await session();
  requirePermission(current.user.role, "stock:read");
  const { id } = await context.params;
  return Response.json(await getComponent(id));
});

export const PATCH = handle(async (request: Request, context: Context) => {
  const current = await session();
  requirePermission(current.user.role, "stock:write");
  const { id } = await context.params;
  const input = updateComponentSchema.parse(await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
  }));
  return Response.json(await updateComponent(id, input, current.user.id));
});

export const DELETE = handle(async (_request: Request, context: Context) => {
  const current = await session();
  requirePermission(current.user.role, "stock:write");
  const { id } = await context.params;
  await deleteComponent(id, current.user.id);
  return new Response(null, { status: 204 });
});
