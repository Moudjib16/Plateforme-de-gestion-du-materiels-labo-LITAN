import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { deactivatePlan } from "@/lib/services/maintenance-plans";

/** LIT-23 : désactiver un plan préventif (le matériel n'est plus suivi). */
export const DELETE = handle(
  async (_request: Request, context: { params: Promise<{ id: string }> }) => {
    const session = await auth();
    if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
    requirePermission(session.user.role, "intervention:manage");

    const { id } = await context.params;
    const plan = await deactivatePlan(id, session.user.id);
    return Response.json(plan);
  },
);
