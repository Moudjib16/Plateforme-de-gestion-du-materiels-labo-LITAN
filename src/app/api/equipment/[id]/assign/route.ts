import { requireUser } from "@/lib/api";
import { audit } from "@/lib/audit";
import { ApiError, handle } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { assignEquipmentSchema } from "@/lib/validation/equipment";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** Statuts pour lesquels une affectation n'a pas de sens. */
const UNAVAILABLE = new Set(["LOANED", "MAINTENANCE", "BROKEN", "ARCHIVED"]);

export const POST = handle(async (request: Request, context: Context) => {
  const session = await requireUser("equipment:write");

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  if (body === null) throw new ApiError("BAD_REQUEST", 400, "Corps JSON invalide.");
  const input = assignEquipmentSchema.parse(body);

  try {
    const equipment = await prisma.$transaction(async (tx) => {
      const existing = await tx.equipment.findUnique({
        where: { id },
        select: { id: true, status: true, isArchived: true },
      });
      if (!existing) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
      if (existing.isArchived || UNAVAILABLE.has(existing.status)) {
        throw new ApiError(
          "EQUIPMENT_UNAVAILABLE",
          409,
          "Ce matériel ne peut pas être affecté dans son état actuel.",
        );
      }

      const updated = await tx.equipment.update({
        where: { id },
        data: {
          status: "ASSIGNED",
          currentUserId: input.userId ?? null,
          assignedTeamId: input.teamId ?? null,
        },
        select: {
          id: true,
          reference: true,
          designation: true,
          status: true,
          currentUser: { select: { id: true, fullName: true } },
          assignedTeam: { select: { id: true, name: true } },
        },
      });

      await audit(tx, {
        userId: session.user.id,
        action: "EQUIPMENT_ASSIGN",
        entityType: "Equipment",
        entityId: id,
        payload: { userId: input.userId ?? null, teamId: input.teamId ?? null },
      });

      return updated;
    });

    return Response.json(equipment);
  } catch (error) {
    const code = (error as { code?: unknown })?.code;
    if (code === "P2003") {
      throw new ApiError("INVALID_TARGET", 422, "Personne ou équipe introuvable.");
    }
    if (code === "P2025") throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");
    throw error;
  }
});
