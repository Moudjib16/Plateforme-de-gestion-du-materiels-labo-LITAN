import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { archiveEquipment, getEquipment, updateEquipment } from "@/lib/services/equipment";
import { updateEquipmentSchema } from "@/lib/validation/equipment";

type Context = { params: Promise<{ id: string }> };

async function requireSession() {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  return session;
}

/** LIT-05 : la fiche reste lisible après archivage, c'est ce qui la garde dans l'historique. */
export const GET = handle(async (_request: Request, context: Context) => {
  const session = await requireSession();
  requirePermission(session.user.role, "equipment:read");

  const { id } = await context.params;
  return Response.json(await getEquipment(id));
});

/** LIT-05 : corriger une fiche. ADMIN seulement (`equipment:write`). */
export const PATCH = handle(async (request: Request, context: Context) => {
  const session = await requireSession();
  requirePermission(session.user.role, "equipment:write");

  const body: unknown = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
  });
  const input = updateEquipmentSchema.parse(body);

  const { id } = await context.params;
  return Response.json(await updateEquipment(id, input, session.user.id));
});

/** LIT-05 : archiver. La ligne quitte le catalogue et reste consultable telle quelle. */
export const DELETE = handle(async (_request: Request, context: Context) => {
  const session = await requireSession();
  requirePermission(session.user.role, "equipment:write");

  const { id } = await context.params;
  await archiveEquipment(id, session.user.id);
  return new Response(null, { status: 204 });
});
