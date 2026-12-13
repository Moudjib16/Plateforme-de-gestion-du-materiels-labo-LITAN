import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { returnLoan } from "@/lib/services/loans";
import { returnLoanSchema } from "@/lib/validation/loan";

type Context = { params: Promise<{ id: string }> };

/**
 * LIT-12 : enregistrer un retour (`loan:return`). L'état du matériel est
 * obligatoire ; le service remet le matériel disponible ou le laisse en panne.
 */
export const POST = handle(async (request: Request, context: Context) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "loan:return");

  const body: unknown = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
  });
  const { returnCondition } = returnLoanSchema.parse(body);

  const { id } = await context.params;
  return Response.json(await returnLoan(id, returnCondition, session.user.id));
});
