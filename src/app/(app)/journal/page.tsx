import Link from "next/link";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { auth } from "@/auth";
import { can } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { Select } from "@/components/ui/select";
import { actionLabel, entityLabel } from "@/lib/audit-labels";
import { parsePagination } from "@/lib/pagination";
import {
  Card,
  EmptyState,
  PageHeader,
  buttonClass,
  inputClass,
  labelClass,
  rowClass,
  tableClass,
  tdClass,
  thClass,
} from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

const dateFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "short",
  timeStyle: "short",
});

export default async function JournalPage(props: PageProps<"/journal">) {
  const session = await auth();
  if (!session) redirect("/login");
  if (!can(session.user.role, "audit:read")) redirect("/dashboard");

  const search = await props.searchParams;
  const action = typeof search.action === "string" ? search.action : "";
  const userId = typeof search.userId === "string" ? search.userId : "";
  const rawPage = typeof search.page === "string" ? search.page : "";
  const pagination = parsePagination(new URLSearchParams({ page: rawPage }));

  const where: Prisma.AuditLogWhereInput = {
    ...(action ? { action } : {}),
    ...(userId ? { userId } : {}),
  };

  const [items, total, actions, users] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: { user: { select: { id: true, fullName: true, username: true } } },
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      distinct: ["action"],
      select: { action: true },
      orderBy: { action: "asc" },
    }),
    prisma.user.findMany({
      select: { id: true, fullName: true },
      orderBy: { fullName: "asc" },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pagination.pageSize));

  function pageHref(page: number) {
    const query = new URLSearchParams();
    if (action) query.set("action", action);
    if (userId) query.set("userId", userId);
    query.set("page", String(page));
    return `/journal?${query.toString()}`;
  }

  return (
    <>
      <PageHeader
        title="Journal"
        subtitle="Historique des actions enregistrées dans la plateforme."
      />

      <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-56">
          <label htmlFor="journal-action" className={labelClass}>
            Action
          </label>
          <div className="mt-1">
            <Select
              id="journal-action"
              name="action"
              options={actions.map((row) => ({ value: row.action, label: actionLabel(row.action) }))}
              defaultValue={action}
              placeholder="Toutes les actions"
            />
          </div>
        </div>

        <div className="w-full sm:w-64">
          <label htmlFor="journal-user" className={labelClass}>
            Utilisateur
          </label>
          <div className="mt-1">
            <Select
              id="journal-user"
              name="userId"
              options={users.map((user) => ({ value: user.id, label: user.fullName }))}
              defaultValue={userId}
              placeholder="Tous les utilisateurs"
            />
          </div>
        </div>

        <button type="submit" className={buttonClass("secondary")}>
          Filtrer
        </button>

        {action || userId ? (
          <Link
            href="/journal"
            className="inline-flex h-10 items-center text-sm font-medium text-navy underline underline-offset-4 hover:text-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
          >
            Réinitialiser
          </Link>
        ) : null}
      </form>

      {items.length === 0 ? (
        <EmptyState
          title="Aucune entrée dans le journal."
          hint="Les actions enregistrées apparaîtront ici."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-hidden">
            <table className={tableClass}>
              <thead className="bg-surface">
                <tr>
                  <th className={thClass}>Date</th>
                  <th className={thClass}>Utilisateur</th>
                  <th className={thClass}>Action</th>
                  <th className={thClass}>Entité</th>
                  <th className={thClass}>IP</th>
                </tr>
              </thead>
              <tbody>
                {items.map((entry) => (
                  <tr key={entry.id} className={rowClass}>
                    <td className={`${tdClass} whitespace-nowrap`}>
                      {dateFormat.format(entry.createdAt)}
                    </td>
                    <td className={tdClass}>
                      {entry.user ? (
                        <>
                          <span className="block">{entry.user.fullName}</span>
                          <span className="block font-mono text-xs text-grey">
                            {entry.user.username}
                          </span>
                        </>
                      ) : (
                        <span className="text-grey">—</span>
                      )}
                    </td>
                    <td className={tdClass}>{actionLabel(entry.action)}</td>
                    <td className={tdClass}>
                      <span className="block">{entityLabel(entry.entityType)}</span>
                      {entry.entityId ? (
                        <span className="block max-w-48 truncate font-mono text-xs text-grey">
                          {entry.entityId}
                        </span>
                      ) : null}
                    </td>
                    <td className={`${tdClass} font-mono text-xs`}>{entry.ip ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-grey">
        <span>
          {total} entrée{total > 1 ? "s" : ""}
        </span>
        <div className="flex items-center gap-3">
          {pagination.page > 1 ? (
            <Link href={pageHref(pagination.page - 1)} className={buttonClass("secondary")}>
              Précédent
            </Link>
          ) : null}
          <span>
            Page {pagination.page} sur {totalPages}
          </span>
          {pagination.page < totalPages ? (
            <Link href={pageHref(pagination.page + 1)} className={buttonClass("secondary")}>
              Suivant
            </Link>
          ) : null}
        </div>
      </div>
    </>
  );
}
