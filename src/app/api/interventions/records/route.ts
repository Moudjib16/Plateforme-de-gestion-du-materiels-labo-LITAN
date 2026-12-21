import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { recordIntervention } from "@/lib/services/maintenance-admin";
import { recordInterventionSchema } from "@/lib/validation/maintenance-admin";

/**
 * LIT-17 : enregistrer une intervention déjà réalisée (réparation ou
 * maintenance préventive) dans l'historique (`intervention:manage`).
 */
export const POST = handle(async (request: Request) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "intervention:manage");

  const body: unknown = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
  });
  const input = recordInterventionSchema.parse(body);

  const recorded = await recordIntervention(input, session.user.id);
  return Response.json(recorded, { status: 201 });
});
