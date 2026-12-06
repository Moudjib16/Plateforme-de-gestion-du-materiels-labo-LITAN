import { type NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/api";
import { ApiError, handle } from "@/lib/errors";
import { closeInterventionSchema } from "@/lib/validation/maintenance";
import { closeIntervention } from "@/lib/services/maintenance";

export const dynamic = "force-dynamic";

export const POST = handle(
  async (request: NextRequest, context: RouteContext<"/api/interventions/[id]/close">) => {
    const session = await requireUser("intervention:manage");
    const { id } = await context.params;

    const body: unknown = await request.json().catch(() => {
      throw new ApiError("BAD_REQUEST", 400, "Corps JSON invalide.");
    });
    const input = closeInterventionSchema.parse(body);
    const intervention = await closeIntervention(id, input, session.user.id);

    return NextResponse.json(intervention);
  },
);
