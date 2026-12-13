import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { rejectLoan } from "@/lib/services/loans";
import { rejectLoanSchema } from "@/lib/validation/loan";

/**
 * LIT-11 : refuser une demande (`loan:validate`). Le motif est obligatoire
 * et visible par le demandeur (422 si absent ou trop court).
 */
export const POST = handle(
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const session = await auth();
    if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
    requirePermission(session.user.role, "loan:validate");

    const { id } = await context.params;
    const body: unknown = await request.json().catch(() => {
      throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
    });
    const { reason } = rejectLoanSchema.parse(body);

    const loan = await rejectLoan(id, session.user.id, reason);
    return Response.json(loan);
  },
);
