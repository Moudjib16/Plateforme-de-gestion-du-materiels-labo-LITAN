import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { requestLoan } from "@/lib/services/loans";
import { createLoanSchema } from "@/lib/validation/loan";

/**
 * LIT-10 : demander un emprunt (`loan:request`, donc jamais un invité).
 * Le demandeur est la session, pas un champ du corps : on ne demande pas
 * un emprunt au nom de quelqu'un d'autre.
 */
export const POST = handle(async (request: Request) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "loan:request");

  const body: unknown = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
  });
  const input = createLoanSchema.parse(body);

  const loan = await requestLoan(input, session.user.id);
  return Response.json(loan, { status: 201 });
});
