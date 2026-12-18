import { auth } from "@/auth";
import {
  app,
  requestStatusLabels,
  requests as copy,
  requestTypeLabels,
} from "@/lib/i18n/fr";
import { can } from "@/lib/rbac";
import { getRequestFormOptions, listMyRequests } from "@/lib/services/requests";
import { RequestForm } from "./request-form";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short" });

const statusBadge = {
  highlight: "inline-flex rounded-full bg-orange/10 px-2 py-0.5 text-xs font-medium text-navy",
  neutral: "inline-flex rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-grey",
} as const;

/** LIT-18 : déclarer un besoin et retrouver toutes ses demandes. */
export default async function RequestsPage() {
  const session = await auth();

  // Confort d'affichage : la seule vérité est le 403 des routes /api/requests.
  if (!session || !can(session.user.role, "request:create")) {
    return (
      <div role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-navy">
        <p className="font-semibold">{app.accessDenied}</p>
        <p className="mt-1">{app.accessDeniedText}</p>
      </div>
    );
  }

  const [mine, options] = await Promise.all([
    listMyRequests(session.user.id),
    getRequestFormOptions(),
  ]);

  return (
    <>
      <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
        {copy.eyebrow}
      </p>
      <h1 className="mt-1 text-3xl font-semibold text-navy">{copy.title}</h1>
      <p className="mt-1 text-grey">{copy.subtitle}</p>

      <section aria-labelledby="declare-title" className="mt-8 rounded-xl border border-line bg-white p-5">
        <h2 id="declare-title" className="text-lg font-semibold text-navy">
          {copy.formTitle}
        </h2>
        <p className="mt-1 text-sm text-grey">{copy.formSubtitle}</p>
        <RequestForm components={options.components} />
      </section>

      <section aria-labelledby="my-requests-title" className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="my-requests-title" className="text-lg font-semibold text-navy">
            {copy.listTitle}
          </h2>
          <span className={statusBadge.neutral}>{copy.listCount(mine.length)}</span>
        </div>

        {mine.length === 0 ? (
          <p className="rounded-xl border border-line bg-white p-6 text-center text-grey">
            {copy.listEmpty}
          </p>
        ) : (
          <div className="divide-y divide-line rounded-xl border border-line bg-white">
            {mine.map((request) => (
              <article
                key={request.id}
                className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-medium text-navy">{request.itemLabel}</h3>
                    <span className="inline-flex rounded-full border border-line px-2 py-0.5 text-xs font-medium text-grey">
                      {requestTypeLabels[request.type]}
                    </span>
                    <span
                      className={
                        request.status === "PENDING" || request.status === "IN_PROGRESS"
                          ? statusBadge.highlight
                          : statusBadge.neutral
                      }
                    >
                      {requestStatusLabels[request.status]}
                    </span>
                  </div>
                  <p className="text-xs text-grey">
                    {copy.quantityValue(request.quantity)}
                    {request.component ? ` · ${copy.componentLine(request.component.name)}` : ""}
                  </p>
                  <p className="text-sm text-navy">{request.justification}</p>
                </div>
                <p className="shrink-0 text-xs text-grey">
                  {copy.createdAt} {dateFormat.format(request.createdAt)}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
