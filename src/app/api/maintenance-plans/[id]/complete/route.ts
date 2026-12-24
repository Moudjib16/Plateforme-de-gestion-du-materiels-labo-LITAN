import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { completePlan } from "@/lib/services/maintenance-plans";
import { completePlanSchema } from "@/lib/validation/maintenance-plan";

/**
 * LIT-23 : entretien préventif réalisé. Clôt la tâche ouverte, enregistre le
 * compte rendu et décale la prochaine échéance de N mois.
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
    const input = completePlanSchema.parse(body);

    const updated = await completePlan(id, input, session.user.id);
    return Response.json(updated);
  },
);
