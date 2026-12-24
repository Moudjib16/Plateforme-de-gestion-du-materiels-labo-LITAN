import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { exportResponse } from "@/lib/exports/formatters";
import { requirePermission } from "@/lib/rbac";
import { buildEquipmentHistoryExportTable } from "@/lib/services/exports";
import { parseExportFormat } from "@/lib/validation/export";

type Context = { params: Promise<{ id: string }> };

/** LIT-24 : export Excel ou PDF de l'historique d'un matériel (ADMIN, `export:read`). */
export const GET = handle(async (request: Request, context: Context) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "export:read");

  const { id } = await context.params;
  const format = parseExportFormat(new URL(request.url).searchParams);

  const { table, reference } = await buildEquipmentHistoryExportTable(id);
  return exportResponse(table, format, `litan-historique-${reference}`);
});
