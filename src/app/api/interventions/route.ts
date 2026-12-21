import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { reportFailure } from "@/lib/services/maintenance";
import { reportFailureSchema } from "@/lib/validation/maintenance";

/**
 * LIT-16 : signaler une panne (`maintenance:report`, donc jamais un invité).
 * Le déclarant est la session, pas un champ du corps.
 */
export const POST = handle(async (request: Request) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "maintenance:report");

  const body: unknown = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
  });
  const input = reportFailureSchema.parse(body);

  const intervention = await reportFailure(input, session.user.id);
  return Response.json(intervention, { status: 201 });
});
