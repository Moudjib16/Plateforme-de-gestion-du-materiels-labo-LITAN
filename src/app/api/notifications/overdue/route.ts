import { timingSafeEqual } from "node:crypto";
import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import { sendOverdueReminders } from "@/lib/services/notifications";

function hasValidCronSecret(request: Request) {
  const secret = process.env.NOTIFICATIONS_CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return false;
  const provided = Buffer.from(header.slice("Bearer ".length), "utf8");
  const expected = Buffer.from(secret, "utf8");
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

/**
 * LIT-25 : envoie les rappels de retard dus. Appelé par le cron quotidien
 * (jeton `NOTIFICATIONS_CRON_SECRET`) ou manuellement par un administrateur.
 * L'opération est idempotente : chaque emprunt n'est relancé qu'une fois.
 */
export const POST = handle(async (request: Request) => {
  if (!hasValidCronSecret(request)) {
    const session = await auth();
    if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
    requirePermission(session.user.role, "audit:read");
  }
  const summary = await sendOverdueReminders();
  return Response.json(summary);
});
