import { requireUser } from "@/lib/api";
import { ApiError, handle } from "@/lib/errors";
import { getUser, updateUser } from "@/lib/services/users";
import { updateUserSchema } from "@/lib/validation/user";

type Context = { params: Promise<{ id: string }> };

export const GET = handle(async (_request: Request, context: Context) => {
  await requireUser("user:manage");

  const { id } = await context.params;
  return Response.json(await getUser(id));
});

export const PATCH = handle(async (request: Request, context: Context) => {
  const session = await requireUser("user:manage");

  const { id } = await context.params;
  const raw = await request.json().catch(() => null);
  if (raw === null) throw new ApiError("INVALID_JSON", 400, "Corps de requête invalide.");
  const input = updateUserSchema.parse(raw);

  return Response.json(await updateUser(id, input, session.user.id));
});
