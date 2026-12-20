import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { createRequest, listMyRequests } from "@/lib/services/requests";
import { createRequestSchema } from "@/lib/validation/request";

/**
 * LIT-18 : déclarer un besoin et consulter ses demandes (`request:create`).
 * Le demandeur est la session ; un invité est refusé en 403 par la matrice.
 */
export const GET = handle(async () => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "request:create");

  const items = await listMyRequests(session.user.id);
  return Response.json({ items, total: items.length, page: 1, pageSize: items.length });
});

export const POST = handle(async (request: Request) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "request:create");

  const body: unknown = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
  });
  const input = createRequestSchema.parse(body);

  const created = await createRequest(input, session.user.id);
  return Response.json(created, { status: 201 });
});
