import type { Prisma } from "@prisma/client";

type AuditInput = {
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  payload?: Prisma.InputJsonValue;
  ip?: string | null;
};

/**
 * Journal append-only. Prend le client de transaction pour que l'écriture métier
 * et sa trace réussissent ou échouent ensemble.
 */
export function audit(db: Prisma.TransactionClient, input: AuditInput) {
  return db.auditLog.create({ data: input });
}
