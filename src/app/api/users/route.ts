import { requireUser } from "@/lib/api";
import { ApiError, handle } from "@/lib/errors";
import { parsePagination } from "@/lib/pagination";
import { createUser, listUsers } from "@/lib/services/users";
import { createUserSchema } from "@/lib/validation/user";

export const GET = handle(async (request: Request) => {
  await requireUser("user:manage");

  const { searchParams } = new URL(request.url);
  const pagination = parsePagination(searchParams);
  const { items, total } = await listUsers(pagination, searchParams.get("search") ?? undefined);

  return Response.json({
    items,
    total,
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
});

export const POST = handle(async (request: Request) => {
  const session = await requireUser("user:manage");

  const raw = await request.json().catch(() => null);
  if (raw === null) throw new ApiError("INVALID_JSON", 400, "Corps de requête invalide.");
  const input = createUserSchema.parse(raw);

  const user = await createUser(input, session.user.id);
  return Response.json(user, {
    status: 201,
    headers: { Location: `/api/users/${user.id}` },
  });
});
