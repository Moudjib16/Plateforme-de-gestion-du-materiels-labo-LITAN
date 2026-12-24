import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { setMaintenancePlanActive } from "@/lib/services/maintenance-plans";
import { updateMaintenancePlanSchema } from "@/lib/validation/maintenance-plan";

type Context = { params: Promise<{ id: string }> };

/** LIT-23 : désactiver ou réactiver un plan préventif (`intervention:manage`, ADMIN). */
export const PATCH = handle(async (request: Request, context: Context) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "intervention:manage");

  const { id } = await context.params;
  const body: unknown = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
  });
  const input = updateMaintenancePlanSchema.parse(body);

  const plan = await setMaintenancePlanActive(id, input.isActive, session.user.id);
  return Response.json(plan);
});
