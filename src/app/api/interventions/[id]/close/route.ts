import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { closeIntervention } from "@/lib/services/maintenance-admin";
import { closeInterventionSchema } from "@/lib/validation/maintenance-admin";

/**
 * LIT-17 : clôturer une intervention (`intervention:manage`, administrateur).
 * Résultat obligatoire ; le matériel redevient disponible s'il n'a plus
 * d'intervention ouverte.
 */
export const POST = handle(
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const session = await auth();
    if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
    requirePermission(session.user.role, "intervention:manage");

    const { id } = await context.params;
    const body: unknown = await request.json().catch(() => {
      throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
    });
    const input = closeInterventionSchema.parse(body);

    const closed = await closeIntervention(id, input, session.user.id);
    return Response.json(closed);
  },
);
