import { requireUser } from "@/lib/api";
import { ApiError, handle } from "@/lib/errors";
import { clientIp } from "@/lib/rate-limit";
import { rejectLoan } from "@/lib/services/loans";
import { rejectLoanSchema } from "@/lib/validation/loan";

export const POST = handle(
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const session = await requireUser("loan:validate");
    const { id } = await context.params;

    const body = await request.json().catch(() => null);
    if (body === null) throw new ApiError("BAD_REQUEST", 400, "Corps JSON invalide.");

    const { reason } = rejectLoanSchema.parse(body);
    const loan = await rejectLoan(id, session.user.id, reason, clientIp(request.headers));
    return Response.json(loan);
  },
);
