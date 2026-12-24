import type { Role } from "@prisma/client";
import { ApiError } from "./errors";

// Matrice RBAC (docs/API-CONVENTIONS.md). Étendre ici, jamais dans les routes.
export const PERMISSIONS = {
  "equipment:read": ["ADMIN", "TEAM_LEAD", "MEMBER", "ASSOCIATE", "GUEST"],
  "equipment:history": ["ADMIN", "TEAM_LEAD", "MEMBER", "ASSOCIATE"],
  "equipment:write": ["ADMIN"],
  "equipment:assign": ["ADMIN"],
  "equipment:qr": ["ADMIN"],
  "stock:read": ["ADMIN", "TEAM_LEAD", "MEMBER", "ASSOCIATE"],
  "stock:write": ["ADMIN"],
  "loan:request": ["ADMIN", "TEAM_LEAD", "MEMBER", "ASSOCIATE"],
  "loan:validate": ["ADMIN", "TEAM_LEAD"],
  "loan:return": ["ADMIN", "TEAM_LEAD"],
  "maintenance:report": ["ADMIN", "TEAM_LEAD", "MEMBER", "ASSOCIATE"],
  "intervention:manage": ["ADMIN"],
  "request:create": ["ADMIN", "TEAM_LEAD", "MEMBER", "ASSOCIATE"],
  "request:validate": ["ADMIN"],
  "request:transition": ["ADMIN", "TEAM_LEAD"],
  "audit:read": ["ADMIN"],
  "dashboard:read": ["ADMIN"],
  "export:read": ["ADMIN"],
  "user:manage": ["ADMIN"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role | undefined, permission: Permission): boolean {
  return role !== undefined && (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

/**
 * Route handlers : lève une ApiError 403 (convertie par `handle`).
 * Le périmètre « son équipe » d'un TEAM_LEAD se vérifie dans le service :
 * la matrice ne connaît pas le contexte de la ressource.
 */
export function requirePermission(role: Role | undefined, permission: Permission): void {
  if (!can(role, permission)) {
    throw new ApiError("FORBIDDEN", 403, "Accès refusé.");
  }
}
