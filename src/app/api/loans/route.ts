import { requireUser } from "@/lib/api";
import { ApiError, handle } from "@/lib/errors";
import { clientIp } from "@/lib/rate-limit";
import { can } from "@/lib/rbac";
import { listLoans, requestLoan } from "@/lib/services/loans";
import { createLoanSchema, listLoansQuerySchema } from "@/lib/validation/loan";

export const GET = handle(async (request: Request) => {
  const session = await requireUser("loan:request");
  const { searchParams } = new URL(request.url);
  const query = listLoansQuerySchema.parse({
    status: searchParams.get("status") || undefined,
    page: searchParams.get("page") || undefined,
    pageSize: searchParams.get("pageSize") || undefined,
  });

  // loan:validate est portée par ADMIN et TEAM_LEAD : eux voient tout,
  // les autres rôles ne voient que leurs propres demandes.
  const requesterId = can(session.user.role, "loan:validate") ? undefined : session.user.id;

  const { items, total } = await listLoans(
    {
      page: query.page,
      pageSize: query.pageSize,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    },
    { status: query.status, requesterId },
  );

  return Response.json({ items, total, page: query.page, pageSize: query.pageSize });
});

export const POST = handle(async (request: Request) => {
  const session = await requireUser("loan:request");
  const body = await request.json().catch(() => null);
  if (body === null) throw new ApiError("BAD_REQUEST", 400, "Corps JSON invalide.");

  const input = createLoanSchema.parse(body);
  const loan = await requestLoan(session.user.id, input, clientIp(request.headers));
  return Response.json(loan, {
    status: 201,
    headers: { Location: `/api/loans/${loan.id}` },
  });
});
