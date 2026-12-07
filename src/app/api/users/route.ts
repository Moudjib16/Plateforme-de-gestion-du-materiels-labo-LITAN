import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { parsePagination } from "@/lib/pagination";
import { requirePermission } from "@/lib/rbac";
import { createUser, listUsers } from "@/lib/services/users";
import { createUserSchema } from "@/lib/validation/user";

/** LIT-02 : liste des comptes (ADMIN, `user:manage`). */
export const GET = handle(async (request: Request) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "user:manage");

  const pagination = parsePagination(new URL(request.url).searchParams);
  const { items, total } = await listUsers(pagination);
  return Response.json({ items, total, page: pagination.page, pageSize: pagination.pageSize });
});

/** LIT-02 : créer un compte avec un rôle (ADMIN, `user:manage`). */
export const POST = handle(async (request: Request) => {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "user:manage");

  const body: unknown = await request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
  });
  const input = createUserSchema.parse(body);

  const user = await createUser(input, session.user.id);
  return Response.json(user, { status: 201, headers: { Location: `/api/users/${user.id}` } });
});
