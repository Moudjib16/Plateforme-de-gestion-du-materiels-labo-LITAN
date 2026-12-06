import { auth } from "@/auth";
import { ApiError } from "@/lib/errors";
import { requirePermission, type Permission } from "@/lib/rbac";

/** Session obligatoire : lève 401 (converti par `handle`). */
export async function requireSession() {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  return session;
}

/** Session + permission : lève 401 puis 403. */
export async function requireUser(permission: Permission) {
  const session = await requireSession();
  requirePermission(session.user.role, permission);
  return session;
}
