import type { Prisma } from "@prisma/client";
import { ApiError } from "@/lib/errors";
import type { Pagination } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";

export type EquipmentHistoryEntry = {
  id: string;
  createdAt: string;
  action: string;
  actor: { id: string; fullName: string } | null;
  target: { kind: "user" | "team"; id: string; name: string } | null;
  details: Record<string, unknown> | null;
};

const SAFE_DETAIL_KEYS = [
  "fields",
  "startDate",
  "endDate",
  "returnCondition",
  "reason",
  "previousStatus",
  "restoredStatus",
  "status",
  "targetType",
  "assignedUserName",
  "assignedTeamName",
  "previousUserName",
  "previousTeamName",
] as const;

type PayloadRecord = Record<string, Prisma.JsonValue>;

function asRecord(value: Prisma.JsonValue | null | undefined): PayloadRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as PayloadRecord;
}

function readString(record: PayloadRecord | null, key: string): string | null {
  if (!record) return null;
  const value = record[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function sanitizeDetails(payload: PayloadRecord | null): Record<string, unknown> | null {
  if (!payload) return null;
  const details: Record<string, unknown> = {};
  for (const key of SAFE_DETAIL_KEYS) {
    if (payload[key] !== undefined && payload[key] !== null) {
      details[key] = payload[key];
    }
  }
  return Object.keys(details).length > 0 ? details : null;
}

type RawTargetRef =
  | { kind: "user"; id: string; name: string | null }
  | { kind: "team"; id: string; name: string | null };

function extractTargetRef(
  entityType: string,
  entityId: string | null,
  action: string,
  payload: PayloadRecord | null,
  loanRequesters: Map<string, { id: string; fullName: string }>,
): RawTargetRef | null {
  if (entityType === "Loan" && entityId) {
    const requester = loanRequesters.get(entityId);
    return requester ? { kind: "user", id: requester.id, name: requester.fullName } : null;
  }
  if (entityType !== "Equipment" || !payload) return null;

  if (action === "EQUIPMENT_ASSIGN") {
    const userId = readString(payload, "assignedUserId");
    if (userId) return { kind: "user", id: userId, name: readString(payload, "assignedUserName") };
    const teamId = readString(payload, "assignedTeamId");
    if (teamId) return { kind: "team", id: teamId, name: readString(payload, "assignedTeamName") };
  }

  if (action === "EQUIPMENT_UNASSIGN") {
    const prevUserId = readString(payload, "previousUserId");
    if (prevUserId) {
      return { kind: "user", id: prevUserId, name: readString(payload, "previousUserName") };
    }
    const prevTeamId = readString(payload, "previousTeamId");
    if (prevTeamId) {
      return { kind: "team", id: prevTeamId, name: readString(payload, "previousTeamName") };
    }
  }

  if (action === "EQUIPMENT_UPDATE") {
    const after = asRecord(payload.after);
    const currentUserId = readString(after, "currentUserId");
    if (currentUserId) return { kind: "user", id: currentUserId, name: null };
  }

  return null;
}

/**
 * LIT-13 : historique en lecture seule des mouvements et affectations d'un matériel,
 * du plus récent au plus ancien. Consultable même une fois le matériel archivé.
 */
async function loadEquipmentHistory(
  equipmentId: string,
  pagination?: Pagination,
): Promise<{
  equipment: { id: string; reference: string; designation: string };
  items: EquipmentHistoryEntry[];
  total: number;
}> {
  const equipment = await prisma.equipment.findUnique({
    where: { id: equipmentId },
    select: { id: true, reference: true, designation: true },
  });
  if (!equipment) throw new ApiError("NOT_FOUND", 404, "Matériel introuvable.");

  const [loans, interventions] = await Promise.all([
    prisma.loan.findMany({
      where: { equipmentId },
      select: { id: true, requester: { select: { id: true, fullName: true } } },
    }),
    prisma.intervention.findMany({
      where: { equipmentId },
      select: { id: true },
    }),
  ]);

  const loanRequesters = new Map(loans.map((loan) => [loan.id, loan.requester]));
  const orConditions: Prisma.AuditLogWhereInput[] = [
    { entityType: "Equipment", entityId: equipmentId },
  ];
  if (loans.length > 0) {
    orConditions.push({ entityType: "Loan", entityId: { in: loans.map((l) => l.id) } });
  }
  if (interventions.length > 0) {
    orConditions.push({
      entityType: "Intervention",
      entityId: { in: interventions.map((i) => i.id) },
    });
  }

  const where: Prisma.AuditLogWhereInput = { OR: orConditions };

  const [rows, total] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: pagination?.skip,
      take: pagination?.take,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        payload: true,
        createdAt: true,
        user: { select: { id: true, fullName: true } },
      },
    }),
    prisma.auditLog.count({ where }),
  ]);

  const missingUserIds = new Set<string>();
  const missingTeamIds = new Set<string>();

  const parsedRows = rows.map((row) => {
    const payload = asRecord(row.payload);
    const ref = extractTargetRef(row.entityType, row.entityId, row.action, payload, loanRequesters);
    if (ref && !ref.name) {
      if (ref.kind === "user") missingUserIds.add(ref.id);
      else missingTeamIds.add(ref.id);
    }
    return { row, payload, ref };
  });

  const [extraUsers, extraTeams] = await Promise.all([
    missingUserIds.size > 0
      ? prisma.user.findMany({
          where: { id: { in: [...missingUserIds] } },
          select: { id: true, fullName: true },
        })
      : Promise.resolve([]),
    missingTeamIds.size > 0
      ? prisma.team.findMany({
          where: { id: { in: [...missingTeamIds] } },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
  ]);

  const userNames = new Map(extraUsers.map((u) => [u.id, u.fullName]));
  const teamNames = new Map(extraTeams.map((t) => [t.id, t.name]));

  const items: EquipmentHistoryEntry[] = parsedRows.map(({ row, payload, ref }) => {
    let target: EquipmentHistoryEntry["target"] = null;
    if (ref) {
      const resolvedName =
        ref.name ??
        (ref.kind === "user" ? userNames.get(ref.id) : teamNames.get(ref.id)) ??
        null;
      if (resolvedName) {
        target = { kind: ref.kind, id: ref.id, name: resolvedName };
      }
    }

    return {
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      action: row.action,
      actor: row.user ? { id: row.user.id, fullName: row.user.fullName } : null,
      target,
      details: sanitizeDetails(payload),
    };
  });

  return { equipment, items, total };
}

export async function listEquipmentHistory(
  equipmentId: string,
  pagination: Pagination,
): Promise<{ items: EquipmentHistoryEntry[]; total: number }> {
  const { items, total } = await loadEquipmentHistory(equipmentId, pagination);
  return { items, total };
}

/** LIT-24 : historique complet d'un matériel pour export Excel / PDF. */
export async function listAllEquipmentHistory(equipmentId: string) {
  return loadEquipmentHistory(equipmentId);
}
