import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { createPlan, listPlans } from "@/lib/services/maintenance-plans";
import { createPlanSchema } from "@/lib/validation/maintenance-plan";

/**
 * LIT-23 : plans de maintenance préventive (`intervention:manage`).
 * Le GET crée au passage les tâches préventives échues (une seule par plan).
 */
export const GET = handle(async () => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "intervention:manage");

  const items = await listPlans();
  return Response.json({ items, total: items.length });
});

export const POST = handle(async (request: Request) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "intervention:manage");

  const body: unknown = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
  });
  const input = createPlanSchema.parse(body);

  const plan = await createPlan(input, session.user.id);
  return Response.json(plan, { status: 201 });
});
