import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { listAuditLogs } from "@/lib/services/audit";
import { auditQuerySchema } from "@/lib/validation/audit";

/**
 * LIT-21 : consulter le journal (`audit:read`, administrateur).
 * Aucune route d'écriture, de modification ou de suppression : le journal
 * est append-only. Filtres : userId, action, from, to ; pagination.
 */
export const GET = handle(async (request: Request) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "audit:read");

  const url = new URL(request.url);
  const query = auditQuerySchema.parse(Object.fromEntries(url.searchParams));

  const result = await listAuditLogs(query);
  return Response.json(result);
});
