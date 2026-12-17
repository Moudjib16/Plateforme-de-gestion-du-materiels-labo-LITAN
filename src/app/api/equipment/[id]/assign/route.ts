import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { assignEquipment } from "@/lib/services/equipment";
import { assignEquipmentSchema } from "@/lib/validation/equipment";

type Context = { params: Promise<{ id: string }> };

/**
 * LIT-14 : affecter durablement un matériel à un membre ou à une équipe, ou
 * retirer l'affectation (`equipment:assign`, ADMIN uniquement).
 */
export const POST = handle(async (request: Request, context: Context) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "equipment:assign");

  const body: unknown = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
  });
  const input = assignEquipmentSchema.parse(body);

  const { id } = await context.params;
  return Response.json(await assignEquipment(id, input, session.user.id));
});
