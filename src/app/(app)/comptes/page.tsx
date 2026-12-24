import Link from "next/link";
import { auth } from "@/auth";
import { getI18n } from "@/lib/i18n/server";
import { parsePagination } from "@/lib/pagination";
import { can } from "@/lib/rbac";
import { getUser, listActiveTeams, listUsers } from "@/lib/services/users";
import { AccountForm } from "./account-form";
import { StatusToggle } from "./status-toggle";

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

const secondaryLink =
  "inline-flex h-11 items-center justify-center rounded-md border border-line bg-white px-3 text-sm font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy";

/** LIT-02 : comptes et rôles (maquette 02). */
export default async function AccountsPage(props: PageProps<"/comptes">) {
  const session = await auth();
  const { messages } = await getI18n();
  const { accounts, app, catalogue, roleLabels, userFields } = messages;

  // Confort d'affichage : la seule vérité est le 403 de /api/users.
  if (!can(session?.user.role, "user:manage")) {
    return (
      <div role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-navy">
        <p className="font-semibold">{app.accessDenied}</p>
        <p className="mt-1">{app.accessDeniedText}</p>
      </div>
    );
  }

  const searchParams = await props.searchParams;
  const pagination = parsePagination(new URLSearchParams({ page: first(searchParams.page) ?? "" }));
  const editId = first(searchParams.modifier);
  const createdId = first(searchParams.nouveau);
  const savedId = first(searchParams.modifie);

  // Le compte visé peut être sur une autre page de la liste : on le lit directement.
  const lookup = (id: string | undefined) => (id ? getUser(id).catch(() => undefined) : undefined);
  const [{ items, total, active, admins }, teams, editing, created, saved] = await Promise.all([
    listUsers(pagination),
    listActiveTeams(),
    lookup(editId),
    lookup(createdId),
    lookup(savedId),
  ]);
  const pages = Math.max(1, Math.ceil(total / pagination.pageSize));
  const highlighted = created?.id ?? saved?.id;

  return (
    <>
      <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
        {accounts.eyebrow}
      </p>
      <h1 className="mt-1 text-3xl font-semibold text-navy">{accounts.title}</h1>
      <p className="mt-1 text-grey">{accounts.summary(total, active, admins)}</p>

      {created || saved ? (
        <p
          role="status"
          className="mt-6 rounded-md border-l-4 border-orange bg-white p-4 text-base text-navy"
        >
          {created ? accounts.created(created.username) : saved ? accounts.saved(saved.username) : null}
        </p>
      ) : null}

      <section
        aria-labelledby="account-form-title"
        className="mt-6 rounded-xl border border-line bg-white p-5"
      >
        <h2 id="account-form-title" className="text-lg font-semibold text-navy">
          {editing ? accounts.editTitle(editing.username) : accounts.createTitle}
        </h2>
        <p className="mb-4 mt-1 text-sm text-grey">
          {editId && !editing ? accounts.notFound : accounts.subtitle}
        </p>
        {/* La clé remonte le formulaire : champs vidés après une création, préremplis en modification. */}
        <AccountForm key={editing?.id ?? createdId ?? "new"} teams={teams} account={editing} />
        <p className="mt-4 border-t border-line pt-4 text-sm text-grey">{accounts.roleNotice}</p>
      </section>

      <section aria-labelledby="account-list-title" className="mt-8">
        <h2 id="account-list-title" className="text-lg font-semibold text-navy">
          {accounts.listTitle}
        </h2>
        <p className="mt-1 text-sm text-grey">{accounts.listHint}</p>

        {items.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-grey bg-white p-8 text-center">
            <p className="font-semibold text-navy">{accounts.empty}</p>
          </div>
        ) : (
          <div className="relative mt-4 overflow-x-auto rounded-xl border border-line bg-white">
            <table className="table-stack w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-grey">
                  <th scope="col" className="px-4 py-3 font-medium">
                    {userFields.username}
                  </th>
                  <th scope="col" className="hidden px-4 py-3 font-medium sm:table-cell">
                    {userFields.fullName}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {userFields.role}
                  </th>
                  <th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">
                    {userFields.teamId}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {accounts.state}
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    <span className="sr-only">{accounts.actions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((user) => {
                  const isSelf = user.id === session?.user.id;
                  return (
                    <tr
                      key={user.id}
                      className={`border-b border-line align-top last:border-b-0 max-sm:px-4 ${
                        user.id === highlighted || user.id === editing?.id ? "bg-surface" : ""
                      }`}
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-navy">
                        {user.username}
                        {isSelf ? <span className="ml-1 font-sans text-grey">({accounts.you})</span> : null}
                        <span className="mt-0.5 block font-sans text-grey sm:hidden">{user.fullName}</span>
                      </td>
                      <td className="hidden px-4 py-3 text-navy sm:table-cell">{user.fullName}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
                            user.role === "ADMIN"
                              ? "border border-navy text-navy"
                              : "border border-line bg-surface text-grey"
                          }`}
                        >
                          {roleLabels[user.role]}
                        </span>
                      </td>
                      <td className="hidden px-4 py-3 text-navy md:table-cell">
                        {user.team?.name ?? accounts.none}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
                            user.isActive
                              ? "border border-line bg-surface text-grey"
                              : "bg-orange text-navy"
                          }`}
                        >
                          {user.isActive ? accounts.active : accounts.inactive}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-start gap-2 sm:justify-end lg:flex-nowrap">
                          <Link
                            href={`/comptes?modifier=${user.id}${pagination.page > 1 ? `&page=${pagination.page}` : ""}`}
                            aria-label={accounts.editLabel(user.username)}
                            className={secondaryLink}
                          >
                            {accounts.edit}
                          </Link>
                          {isSelf ? null : (
                            <StatusToggle id={user.id} username={user.username} isActive={user.isActive} />
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pages > 1 ? (
          <nav aria-label={accounts.pagination} className="mt-4 flex items-center justify-between text-sm">
            <span className="text-grey">{catalogue.page(pagination.page, pages)}</span>
            <div className="flex gap-2">
              {pagination.page > 1 ? (
                <Link href={`/comptes?page=${pagination.page - 1}`} className={secondaryLink}>
                  {catalogue.previous}
                </Link>
              ) : null}
              {pagination.page < pages ? (
                <Link href={`/comptes?page=${pagination.page + 1}`} className={secondaryLink}>
                  {catalogue.next}
                </Link>
              ) : null}
            </div>
          </nav>
        ) : null}
      </section>
    </>
  );
}
