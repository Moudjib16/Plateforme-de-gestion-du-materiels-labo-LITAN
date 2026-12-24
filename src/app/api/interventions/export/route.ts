import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { exportResponse } from "@/lib/exports/formatters";
import { requirePermission } from "@/lib/rbac";
import { buildInterventionsExportTable } from "@/lib/services/exports";
import { parseExportFormat } from "@/lib/validation/export";

/**
 * LIT-24 : export Excel ou PDF de l'historique des interventions (ADMIN, `export:read`).
 * Reprend le filtre `?statut=ouvertes` de `/maintenance`.
 */
export const GET = handle(async (request: Request) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "export:read");

  const params = new URL(request.url).searchParams;
  const format = parseExportFormat(params);
  const onlyOpenBreakdowns = params.get("statut") === "ouvertes";

  const table = await buildInterventionsExportTable(onlyOpenBreakdowns);
  return exportResponse(
    table,
    format,
    onlyOpenBreakdowns ? "litan-pannes-ouvertes" : "litan-interventions",
  );
});
