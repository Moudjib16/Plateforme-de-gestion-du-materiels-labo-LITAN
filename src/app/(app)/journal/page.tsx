import Link from "next/link";
import { auth } from "@/auth";
import { intlLocales } from "@/lib/i18n/config";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { listAuditFilterOptions, listAuditLogs } from "@/lib/services/audit";
import { auditQuerySchema } from "@/lib/validation/audit";

export const dynamic = "force-dynamic";

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

const control =
  "mt-1 h-11 w-full rounded-md border border-grey bg-white px-3 text-base text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 focus-visible:ring-offset-white";

/** LIT-21 : journal des accès et des actions, en lecture seule (administrateur). */
export default async function JournalPage(props: PageProps<"/journal">) {
  const session = await auth();
  const { locale, messages } = await getI18n();
  const { app, journal: copy } = messages;
  const dateFormat = new Intl.DateTimeFormat(intlLocales[locale], {
    dateStyle: "short",
    timeStyle: "short",
  });

  if (!can(session?.user.role, "audit:read")) {
    return (
      <div role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-navy">
        <p className="font-semibold">{app.accessDenied}</p>
        <p className="mt-1">{app.accessDeniedText}</p>
      </div>
    );
  }

  const searchParams = await props.searchParams;
  const raw = {
    userId: first(searchParams.userId),
    action: first(searchParams.action),
    from: first(searchParams.from),
    to: first(searchParams.to),
    page: first(searchParams.page),
  };
  const parsed = auditQuerySchema.safeParse(raw);
  const query = parsed.success ? parsed.data : {};
  const invalidMessage = parsed.success
    ? null
    : (parsed.error.issues[0]?.message ?? copy.invalidFilters);
  const formKey = JSON.stringify([
    query.userId ?? "",
    query.action ?? "",
    query.from ?? "",
    query.to ?? "",
  ]);

  const [result, options] = await Promise.all([
    listAuditLogs(query),
    listAuditFilterOptions(),
  ]);

  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));

  function hrefFor(page: number, overrides: Partial<typeof query> = {}) {
    const next = new URLSearchParams();
    const merged = { ...query, ...overrides };
    if (merged.userId) next.set("userId", merged.userId);
    if (merged.action) next.set("action", merged.action);
    if (merged.from) next.set("from", merged.from);
    if (merged.to) next.set("to", merged.to);
    if (page > 1) next.set("page", String(page));
    const qs = next.toString();
    return qs ? `/journal?${qs}` : "/journal";
  }

  return (
    <div className="mx-auto max-w-4xl">
      <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
        {copy.eyebrow}
      </p>
      <h1 className="mt-1 text-3xl font-semibold text-navy">{copy.title}</h1>
      <p className="mt-1 text-grey">{copy.subtitle}</p>

      <section className="mt-6 rounded-xl border border-line bg-white p-5" aria-label={copy.filtersTitle}>
        <form key={formKey} method="get" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
          <div>
            <label htmlFor="journal-user" className="block text-sm font-medium text-navy">
              {copy.user}
            </label>
            <select
              id="journal-user"
              name="userId"
              defaultValue={query.userId ?? ""}
              className={control}
            >
              <option value="">{copy.userAll}</option>
              {options.users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="journal-action" className="block text-sm font-medium text-navy">
              {copy.action}
            </label>
            <select
              id="journal-action"
              name="action"
              defaultValue={query.action ?? ""}
              className={control}
            >
              <option value="">{copy.actionAll}</option>
              {options.actions.map((action) => (
                <option key={action} value={action}>
                  {copy.actions[action] ?? action}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="journal-from" className="block text-sm font-medium text-navy">
              {copy.from}
            </label>
            <input id="journal-from" name="from" type="date" defaultValue={query.from ?? ""} className={control} />
          </div>
          <div>
            <label htmlFor="journal-to" className="block text-sm font-medium text-navy">
              {copy.to}
            </label>
            <input id="journal-to" name="to" type="date" defaultValue={query.to ?? ""} className={control} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="inline-flex h-11 items-center justify-center rounded-md bg-orange px-4 text-base font-medium text-navy transition-opacity hover:opacity-90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
            >
              {copy.search}
            </button>
            <Link
              href="/journal"
              className="inline-flex h-11 items-center justify-center rounded-md border border-line bg-white px-4 text-base font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
            >
              {copy.reset}
            </Link>
          </div>
        </form>
        {invalidMessage ? (
          <p role="alert" className="mt-3 text-sm font-medium text-navy">
            {invalidMessage}
          </p>
        ) : null}
      </section>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-grey">{copy.count(result.total)}</p>
        <p className="text-xs text-grey">{copy.appendOnly}</p>
      </div>

      {result.items.length === 0 ? (
        <div className="mt-3 rounded-xl border border-line bg-white p-8 text-center">
          <p className="font-medium text-navy">{copy.empty}</p>
          <p className="mt-1 text-sm text-grey">{copy.emptyHint}</p>
        </div>
      ) : (
        <div className="mt-3 divide-y divide-line rounded-xl border border-line bg-white">
          {result.items.map((entry) => (
            <article key={entry.id} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-medium text-navy">{copy.actions[entry.action] ?? entry.action}</h2>
                  <span className="inline-flex rounded-full bg-surface px-2 py-0.5 font-mono text-xs text-grey">
                    {entry.action}
                  </span>
                </div>
                <p className="mt-1 text-sm text-grey">
                  {entry.user ? entry.user.fullName : copy.system}
                  {" · "}
                  {copy.entities[entry.entityType] ?? entry.entityType}
                  {entry.entityId ? ` · ${entry.entityId.slice(0, 8)}` : ""}
                </p>
              </div>
              <div className="shrink-0 text-right text-xs text-grey">
                <time dateTime={entry.createdAt.toISOString()}>
                  {dateFormat.format(entry.createdAt)}
                </time>
                {entry.ip ? <p className="mt-0.5 font-mono">{entry.ip}</p> : null}
              </div>
            </article>
          ))}
        </div>
      )}

      {totalPages > 1 ? (
        <nav aria-label={copy.title} className="mt-4 flex items-center justify-between gap-3">
          <p className="text-sm text-grey">{copy.page(result.page, totalPages)}</p>
          <div className="flex gap-2">
            {result.page > 1 ? (
              <Link
                href={hrefFor(result.page - 1)}
                className="inline-flex h-11 items-center rounded-md border border-line bg-white px-4 text-sm font-medium text-navy hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
              >
                {copy.previous}
              </Link>
            ) : null}
            {result.page < totalPages ? (
              <Link
                href={hrefFor(result.page + 1)}
                className="inline-flex h-11 items-center rounded-md border border-line bg-white px-4 text-sm font-medium text-navy hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
              >
                {copy.next}
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
