import type { Role } from "@prisma/client";

// Matrice RBAC (docs/API-CONVENTIONS.md). Étendre ici, jamais dans les routes.
export const PERMISSIONS = {
  "equipment:read": ["ADMIN", "TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"],
  "equipment:write": ["ADMIN"],
  "stock:read": ["ADMIN", "TEAM_LEAD", "MEMBER", "ASSOCIATE"],
  "stock:write": ["ADMIN"],
  "loan:request": ["ADMIN", "TEAM_LEAD", "MEMBER", "ASSOCIATE"],
  "loan:validate": ["ADMIN", "TEAM_LEAD"],
  "loan:return": ["ADMIN", "TEAM_LEAD"],
  "maintenance:report": ["ADMIN", "TEAM_LEAD", "MEMBER", "ASSOCIATE"],
  "maintenance:manage": ["ADMIN"],
  "request:create": ["ADMIN", "TEAM_LEAD", "MEMBER", "ASSOCIATE"],
  "audit:read": ["ADMIN"],
  "user:manage": ["ADMIN"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role | undefined, permission: Permission): boolean {
  return role !== undefined && (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

/** Renvoie la permission ou lève une réponse 403 — à utiliser dans les route handlers. */
export function requirePermission(role: Role | undefined, permission: Permission): void {
  if (!can(role, permission)) {
    throw Object.assign(new Error("Forbidden"), { status: 403 });
  }
}
