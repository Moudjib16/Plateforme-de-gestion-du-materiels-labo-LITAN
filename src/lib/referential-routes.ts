import { auth } from "@/auth";
import { ApiError, handle } from "@/lib/errors";
import { requirePermission } from "@/lib/rbac";
import {
  createReferential,
  deleteReferential,
  listReferentials,
  updateReferential,
  type ReferentialKind,
} from "@/lib/services/referentials";
import { createReferentialSchema, updateReferentialSchema } from "@/lib/validation/referential";

/**
 * LIT-06 : les trois référentiels ont la même forme (nom, archivage, refus de
 * suppression si utilisé), donc un seul jeu de handlers. Les routes restent
 * distinctes (`/api/categories`, `/api/locations`, `/api/suppliers`) : c'est le
 * contrat public (docs/API-CONVENTIONS.md), pas une factorisation à faire.
 */
type Context = { params: Promise<{ id: string }> };

/** Pluriel irrégulier : `/api/categorys` n'existe pas. */
const SEGMENTS = {
  category: "categories",
  location: "locations",
  supplier: "suppliers",
} as const satisfies Record<ReferentialKind, string>;

async function requireAdmin() {
  const session = await auth();
  if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.");
  requirePermission(session.user.role, "equipment:write");
  return session;
}

async function readBody(request: Request) {
  return request.json().catch(() => {
    throw new ApiError("BAD_REQUEST", 400, "Requête illisible.");
  });
}

export function collectionHandlers(kind: ReferentialKind) {
  const GET = handle(async () => {
    await requireAdmin();
    const items = await listReferentials(kind);
    return Response.json({ items, total: items.length, page: 1, pageSize: items.length });
  });

  const POST = handle(async (request: Request) => {
    const session = await requireAdmin();
    const input = createReferentialSchema.parse(await readBody(request));
    const row = await createReferential(kind, input, session.user.id);
    return Response.json(row, {
      status: 201,
      headers: { Location: `/api/${SEGMENTS[kind]}/${row.id}` },
    });
  });

  return { GET, POST };
}

export function itemHandlers(kind: ReferentialKind) {
  const PATCH = handle(async (request: Request, context: Context) => {
    const session = await requireAdmin();
    const { id } = await context.params;
    const input = updateReferentialSchema.parse(await readBody(request));
    return Response.json(await updateReferential(kind, id, input, session.user.id));
  });

  /** Archiver sort la ligne des listes ; supprimer n'est permis que si rien ne l'utilise. */
  const DELETE = handle(async (_request: Request, context: Context) => {
    const session = await requireAdmin();
    const { id } = await context.params;
    await deleteReferential(kind, id, session.user.id);
    return new Response(null, { status: 204 });
  });

  return { PATCH, DELETE };
}
