import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { createComponent, listComponents } from "@/lib/services/components";
import { createComponentSchema } from "@/lib/validation/component";

async function session() {
  const current = await auth();
  if (!current) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  return current;
}

/** LIT-08 : le stock est lisible par l'équipe, écrit par l'administrateur. */
export const GET = handle(async () => {
  const current = await session();
  requirePermission(current.user.role, "stock:read");
  const items = await listComponents();
  return Response.json({ items, total: items.length, page: 1, pageSize: items.length });
});

export const POST = handle(async (request: Request) => {
  const current = await session();
  requirePermission(current.user.role, "stock:write");
  const input = createComponentSchema.parse(await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
  }));
  const component = await createComponent(input, current.user.id);
  return Response.json(component, {
    status: 201,
    headers: { Location: `/api/components/${component.id}` },
  });
});
