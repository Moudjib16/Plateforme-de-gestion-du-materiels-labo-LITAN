import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { parsePagination } from "@/lib/pagination";
import { requirePermission } from "@/lib/rbac";
import { listEquipmentHistory } from "@/lib/services/equipment-history";

type Context = { params: Promise<{ id: string }> };

/**
 * LIT-13 : historique non modifiable d'un matériel (lecture seule, `GUEST` exclu).
 * Seul `GET` est exposé : aucune route d'écriture ou de suppression n'existe.
 */
export const GET = handle(async (request: Request, context: Context) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "equipment:history");

  const { id } = await context.params;
  const pagination = parsePagination(new URL(request.url).searchParams);
  const { items, total } = await listEquipmentHistory(id, pagination);

  return Response.json({
    items,
    total,
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
});
