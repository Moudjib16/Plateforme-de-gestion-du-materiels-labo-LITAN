import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { approveLoan } from "@/lib/services/loans";

/**
 * LIT-11 : valider une demande d'emprunt (`loan:validate`).
 * Le validateur est la session : le corps ne le choisit pas. Le service
 * recontrôle le chevauchement et le périmètre d'équipe sous verrou.
 */
export const POST = handle(
  async (_request: Request, context: { params: Promise<{ id: string }> }) => {
    const session = await auth();
    if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
    requirePermission(session.user.role, "loan:validate");

    const { id } = await context.params;
    const loan = await approveLoan(id, session.user.id);
    return Response.json(loan);
  },
);
