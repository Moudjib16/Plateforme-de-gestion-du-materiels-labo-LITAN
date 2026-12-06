import { type NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/api";
import { ApiError, handle } from "@/lib/errors";
import { parsePagination } from "@/lib/pagination";
import { interventionQuerySchema, reportFailureSchema } from "@/lib/validation/maintenance";
import { listInterventions, reportFailure } from "@/lib/services/maintenance";

export const dynamic = "force-dynamic";

export const GET = handle(async (request: NextRequest) => {
  await requireUser("maintenance:report");

  const url = new URL(request.url);
  const filters = interventionQuerySchema.parse(Object.fromEntries(url.searchParams));
  const pagination = parsePagination(url.searchParams);
  const { items, total } = await listInterventions(filters, pagination);

  return NextResponse.json({
    items,
    total,
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
});

export const POST = handle(async (request: NextRequest) => {
  const session = await requireUser("maintenance:report");

  const body: unknown = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Corps JSON invalide.");
  });
  const input = reportFailureSchema.parse(body);
  const intervention = await reportFailure(input, session.user.id);

  return NextResponse.json(intervention, { status: 201 });
});
