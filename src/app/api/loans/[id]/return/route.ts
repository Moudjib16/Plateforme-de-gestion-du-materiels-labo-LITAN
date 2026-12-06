import { requireUser } from "@/lib/api";
import { ApiError, handle } from "@/lib/errors";
import { clientIp } from "@/lib/rate-limit";
import { returnLoan } from "@/lib/services/loans";
import { returnLoanSchema } from "@/lib/validation/loan";

export const POST = handle(
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const session = await requireUser("loan:return");
    const { id } = await context.params;

    const body = await request.json().catch(() => null);
    if (body === null) throw new ApiError("BAD_REQUEST", 400, "Corps JSON invalide.");

    const { returnCondition } = returnLoanSchema.parse(body);
    const loan = await returnLoan(id, session.user.id, returnCondition, clientIp(request.headers));
    return Response.json(loan);
  },
);
