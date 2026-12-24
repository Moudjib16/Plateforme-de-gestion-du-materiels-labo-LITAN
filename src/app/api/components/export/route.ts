import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { exportResponse } from "@/lib/exports/formatters";
import { requirePermission } from "@/lib/rbac";
import { LOW_STOCK_PARAM } from "@/lib/services/dashboard";
import { buildComponentsExportTable } from "@/lib/services/exports";
import { parseExportFormat } from "@/lib/validation/export";

/**
 * LIT-24 : export Excel ou PDF de l'inventaire des composants (ADMIN, `export:read`).
 * Reprend le filtre `?faible=1` de `/composants`.
 */
export const GET = handle(async (request: Request) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "export:read");

  const params = new URL(request.url).searchParams;
  const format = parseExportFormat(params);
  const onlyLow = params.get(LOW_STOCK_PARAM) === "1";

  const table = await buildComponentsExportTable(onlyLow);
  return exportResponse(table, format, onlyLow ? "litan-composants-stock-faible" : "litan-composants");
});
