import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { restoreEquipment } from "@/lib/services/equipment";

type Context = { params: Promise<{ id: string }> };

/**
 * LIT-05 : action métier explicite (docs/API-CONVENTIONS.md), parce qu'archiver
 * et restaurer ne sont pas des modifications de champ comme les autres.
 */
export const POST = handle(async (_request: Request, context: Context) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "equipment:write");

  const { id } = await context.params;
  return Response.json(await restoreEquipment(id, session.user.id));
});
