import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { getUser, updateUser } from "@/lib/services/users";
import { updateUserSchema } from "@/lib/validation/user";

/** LIT-02 : détail d'un compte (ADMIN, `user:manage`). */
export const GET = handle(async (_request: Request, context: RouteContext<"/api/users/[id]">) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "user:manage");

  const { id } = await context.params;
  return Response.json(await getUser(id));
});

/** LIT-02 : modifier, désactiver ou réactiver un compte (ADMIN, `user:manage`). */
export const PATCH = handle(async (request: Request, context: RouteContext<"/api/users/[id]">) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "user:manage");

  const body: unknown = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
  });
  const input = updateUserSchema.parse(body);

  const { id } = await context.params;
  return Response.json(await updateUser(id, input, session.user.id));
});
