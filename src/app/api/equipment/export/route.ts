import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { exportResponse } from "@/lib/exports/formatters";
import { requirePermission } from "@/lib/rbac";
import { buildEquipmentExportTable } from "@/lib/services/exports";
import { equipmentFiltersSchema } from "@/lib/validation/equipment";
import { parseExportFormat } from "@/lib/validation/export";

/**
 * LIT-24 : export Excel ou PDF de l'inventaire matériel (ADMIN, `export:read`).
 * Réutilise exactement les mêmes paramètres de filtre que `/catalogue`.
 */
export const GET = handle(async (request: Request) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "export:read");

  const params = new URL(request.url).searchParams;
  const format = parseExportFormat(params);
  const filters = equipmentFiltersSchema.parse(Object.fromEntries(params));

  const table = await buildEquipmentExportTable(filters);
  return exportResponse(table, format, "litan-inventaire-materiel");
});
