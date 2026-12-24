import Link from "next/link";
import { auth } from "@/auth";
import type { RequestStatus } from "@prisma/client";
import { getI18n } from "@/lib/i18n/server";
import { intlLocales } from "@/lib/i18n/config";
import { can } from "@/lib/rbac";
import {
  getRequestFormOptions,
  listActorNames,
  listMyRequests,
  listRequestsToAdvance,
  readRequestHistory,
} from "@/lib/services/requests";
import { RequestForm } from "./request-form";
import { RequestTimeline } from "./request-timeline";
import { RequestTransitionActions } from "./request-transition";

const statusBadge = {
  highlight: "inline-flex rounded-full bg-orange/10 px-2 py-0.5 text-xs font-medium text-navy",
  positive: "inline-flex rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-navy",
  neutral: "inline-flex rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-grey",
} as const;

const typeBadge =
  "inline-flex rounded-full border border-line px-2 py-0.5 text-xs font-medium text-grey";

function badgeFor(status: RequestStatus) {
  if (status === "PENDING" || status === "IN_PROGRESS") return statusBadge.highlight;
  if (status === "REJECTED") return statusBadge.neutral;
  return statusBadge.positive;
}

/** LIT-18/LIT-19 : déclarer un besoin, suivre ses demandes, faire avancer celles de son périmètre. */
export default async function RequestsPage(props: PageProps<"/demandes">) {
  const session = await auth();
  const { locale, messages } = await getI18n();
  const {
    app,
    requestStatusLabels,
    requests: copy,
    requestTransitions: followUp,
    requestTypeLabels,
  } = messages;
  const dateFormat = new Intl.DateTimeFormat(intlLocales[locale], { dateStyle: "short" });
  const { ouvertes } = await props.searchParams;
  const onlyOpen = ouvertes === "1";

  // Confort d'affichage : la seule vérité est le 403 des routes /api/requests.
  if (!session || !can(session.user.role, "request:create")) {
    return (
      <div role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-navy">
        <p className="font-semibold">{app.accessDenied}</p>
        <p className="mt-1">{app.accessDeniedText}</p>
      </div>
    );
  }

  const canAdvance = can(session.user.role, "request:transition");
  const [mine, options, toAdvance] = await Promise.all([
    listMyRequests(session.user.id),
    getRequestFormOptions(),
    canAdvance ? listRequestsToAdvance(session.user.id) : Promise.resolve([]),
  ]);

  const mineRows = mine.map((request) => ({
    ...request,
    history: readRequestHistory(request.statusHistory),
  }));
  const advanceRows = toAdvance.map((request) => ({
    ...request,
    history: readRequestHistory(request.statusHistory),
  }));
  const actorNames = await listActorNames([
    ...mineRows.flatMap((request) => request.history.map((entry) => entry.byId)),
    ...advanceRows.flatMap((request) => request.history.map((entry) => entry.byId)),
  ]);

  return (
    <>
      <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
        {copy.eyebrow}
      </p>
      <h1 className="mt-1 text-3xl font-semibold text-navy">{copy.title}</h1>
      <p className="mt-1 text-grey">{copy.subtitle}</p>

      {onlyOpen ? (
        <p role="status" className="mt-3 text-sm text-grey">
          {copy.filtered} <Link href="/demandes" className="rounded-sm font-medium text-navy underline underline-offset-4 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy">{copy.filterAll}</Link>
        </p>
      ) : null}
{(!onlyOpen) ? (
      <section aria-labelledby="declare-title" className="mt-8 rounded-xl border border-line bg-white p-5">
        <h2 id="declare-title" className="text-lg font-semibold text-navy">
          {copy.formTitle}
        </h2>
        <p className="mt-1 text-sm text-grey">{copy.formSubtitle}</p>
        <RequestForm components={options.components} />
      </section>
) : null}

      {canAdvance ? (
        <section aria-labelledby="advance-title" className="mt-8">
          <div className="mb-1 flex items-center justify-between gap-3">
            <h2 id="advance-title" className="text-lg font-semibold text-navy">
              {followUp.title}
            </h2>
            <span className={statusBadge.neutral}>{copy.listCount(advanceRows.length)}</span>
          </div>
          <p className="mb-3 text-sm text-grey">{followUp.subtitle}</p>

          {advanceRows.length === 0 ? (
            <p className="rounded-xl border border-line bg-white p-6 text-center text-grey">
              {followUp.empty}
            </p>
          ) : (
            <div className="divide-y divide-line rounded-xl border border-line bg-white">
              {advanceRows.map((request) => (
                <article
                  key={request.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-medium text-navy">{request.itemLabel}</h3>
                      <span className={typeBadge}>{requestTypeLabels[request.type]}</span>
                      <span className={badgeFor(request.status)}>
                        {requestStatusLabels[request.status]}
                      </span>
                    </div>
                    <p className="text-xs text-grey">
                      {copy.quantityValue(request.quantity)}
                      {request.component ? ` · ${copy.componentLine(request.component.name)}` : ""}
                    </p>
                    <p className="text-sm text-navy">{request.justification}</p>
                    <p className="text-xs text-grey">
                      {followUp.requester(request.requester.fullName)} · {copy.createdAt}{" "}
                      {dateFormat.format(request.createdAt)}
                    </p>
                    <RequestTimeline history={request.history} actorNames={actorNames} />
                  </div>
                  <div className="shrink-0 sm:pl-4">
                    <RequestTransitionActions requestId={request.id} status={request.status} />
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}

{(!onlyOpen) ? (
      <section aria-labelledby="my-requests-title" className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="my-requests-title" className="text-lg font-semibold text-navy">
            {copy.listTitle}
          </h2>
          <span className={statusBadge.neutral}>{copy.listCount(mineRows.length)}</span>
        </div>

        {mineRows.length === 0 ? (
          <p className="rounded-xl border border-line bg-white p-6 text-center text-grey">
            {copy.listEmpty}
          </p>
        ) : (
          <div className="divide-y divide-line rounded-xl border border-line bg-white">
            {mineRows.map((request) => (
              <article
                key={request.id}
                className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-medium text-navy">{request.itemLabel}</h3>
                    <span className={typeBadge}>{requestTypeLabels[request.type]}</span>
                    <span className={badgeFor(request.status)}>
                      {requestStatusLabels[request.status]}
                    </span>
                  </div>
                  <p className="text-xs text-grey">
                    {copy.quantityValue(request.quantity)}
                    {request.component ? ` · ${copy.componentLine(request.component.name)}` : ""}
                  </p>
                  <p className="text-sm text-navy">{request.justification}</p>
                  <RequestTimeline history={request.history} actorNames={actorNames} />
                </div>
                <p className="shrink-0 text-xs text-grey">
                  {copy.createdAt} {dateFormat.format(request.createdAt)}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
) : null}
    </>
  );
}
