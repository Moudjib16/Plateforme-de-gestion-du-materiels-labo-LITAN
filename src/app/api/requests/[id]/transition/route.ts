import { requireUser } from "@/lib/api";
import { ApiError, handle } from "@/lib/errors";
import { clientIp } from "@/lib/rate-limit";
import { transitionRequest } from "@/lib/services/requests";
import { transitionRequestSchema } from "@/lib/validation/request";

export const POST = handle(
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    const session = await requireUser("request:transition");
    const { id } = await context.params;

    const body = await request.json().catch(() => null);
    if (body === null) throw new ApiError("BAD_REQUEST", 400, "Corps JSON invalide.");

    const { status } = transitionRequestSchema.parse(body);
    const updated = await transitionRequest(id, session.user.id, status, clientIp(request.headers));
    return Response.json(updated);
  },
);
