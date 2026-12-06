import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { createEquipment } from "@/lib/services/equipment";
import { createEquipmentSchema } from "@/lib/validation/equipment";

/** LIT-04 : enregistrer un matériel (ADMIN, `equipment:write`). */
export const POST = handle(async (request: Request) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "equipment:write");

  const body: unknown = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
  });
  const input = createEquipmentSchema.parse(body);

  const equipment = await createEquipment(input, session.user.id);
  return Response.json(equipment, {
    status: 201,
    headers: { Location: `/api/equipment/${equipment.id}` },
  });
});
