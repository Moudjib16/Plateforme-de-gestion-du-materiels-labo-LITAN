import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { transitionRequest } from "@/lib/services/requests";
import { transitionRequestSchema } from "@/lib/validation/request";

/**
 * LIT-19 : faire avancer une demande (`request:transition` : ADMIN et TEAM_LEAD).
 * L'auteur est la session ; le service vérifie le périmètre d'équipe et
 * refuse tout saut d'étape (`409 INVALID_TRANSITION`), sous verrou de ligne.
 */
export const POST = handle(
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const session = await auth();
    if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
    requirePermission(session.user.role, "request:transition");

    const { id } = await context.params;
    const body: unknown = await request.json().catch(() => {
      throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
    });
    const input = transitionRequestSchema.parse(body);

    const updated = await transitionRequest(id, input.status, session.user.id);
    return Response.json(updated);
  },
);
