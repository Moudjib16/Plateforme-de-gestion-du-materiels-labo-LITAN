import { requireUser } from "@/lib/api";
import { handle } from "@/lib/errors";
import { clientIp } from "@/lib/rate-limit";
import { approveLoan } from "@/lib/services/loans";

export const POST = handle(
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const session = await requireUser("loan:validate");
    const { id } = await context.params;

    const loan = await approveLoan(id, session.user.id, clientIp(request.headers));
    return Response.json(loan);
  },
);
