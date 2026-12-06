import { type NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/api";
import { ApiError, handle } from "@/lib/errors";
import { parsePagination } from "@/lib/pagination";
import { planInputSchema } from "@/lib/validation/maintenance";
import { createPlan, listPlans } from "@/lib/services/maintenance";

export const dynamic = "force-dynamic";

export const GET = handle(async (request: NextRequest) => {
  await requireUser("maintenance:report");

  const pagination = parsePagination(new URL(request.url).searchParams);
  const { items, total } = await listPlans(pagination);

  return NextResponse.json({
    items,
    total,
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
});

export const POST = handle(async (request: NextRequest) => {
  const session = await requireUser("intervention:manage");

  const body: unknown = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Corps JSON invalide.");
  });
  const input = planInputSchema.parse(body);
  const plan = await createPlan(input, session.user.id);

  return NextResponse.json(plan, { status: 201 });
});
