import Link from "next/link";
import { auth } from "@/auth";
import { ExportActions } from "@/components/export-actions";
import { app, maintenanceAdmin as copy } from "@/lib/i18n/fr";
import { prisma } from "@/lib/prisma";
import { can } from "@/lib/rbac";
import { listInterventions } from "@/lib/services/maintenance-admin";
import { CloseInterventionButton } from "./close-intervention-button";
import { RecordInterventionForm } from "./record-intervention-form";

export const dynamic = "force-dynamic";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC" });

function formatDate(value: Date | null) {
  return value ? dateFormat.format(value) : "—";
}

function formatCost(value: unknown) {
  return value === null || value === undefined
    ? "—"
    : `${Number(value).toLocaleString("fr-FR", { minimumFractionDigits: 2 })} DA`;
}

/** LIT-17 : réparations et maintenances préventives (administrateur). */
export default async function MaintenancePage(props: PageProps<"/maintenance">) {
  const session = await auth();
  const { statut } = await props.searchParams;
  const onlyOpen = statut === "ouvertes";

  if (!can(session?.user.role, "intervention:manage")) {
    return (
      <div role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-navy">
        <p className="font-semibold">{app.accessDenied}</p>
        <p className="mt-1">{app.accessDeniedText}</p>
      </div>
    );
  }

  const [open, closed, equipment] = await Promise.all([
    listInterventions(onlyOpen ? "OPEN_BREAKDOWNS" : "OPEN"),
    listInterventions("CLOSED"),
    prisma.equipment.findMany({
      where: { isArchived: false },
      orderBy: { designation: "asc" },
      select: { id: true, reference: true, designation: true },
    }),
  ]);

  const canExport = can(session?.user.role, "export:read");

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
            {copy.eyebrow}
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-navy">{copy.title}</h1>
          <p className="mt-1 text-grey">{copy.subtitle}</p>
        </div>
        {canExport ? (
          <ExportActions
            baseHref="/api/interventions/export"
            query={onlyOpen ? { statut: "ouvertes" } : undefined}
          />
        ) : null}
      </div>

      {onlyOpen ? (
        <p role="status" className="mt-3 text-sm text-grey">
          {copy.filtered} <Link href="/maintenance" className="rounded-sm font-medium text-navy underline underline-offset-4 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy">{copy.filterAll}</Link>
        </p>
      ) : null}

      <section aria-labelledby="open-title" className="mt-8">
        <h2 id="open-title" className="mb-3 text-lg font-semibold text-navy">
          {copy.openTitle}
        </h2>
        {open.length === 0 ? (
          <p className="rounded-xl border border-line bg-white p-6 text-center text-sm text-grey">
            {copy.openEmpty}
          </p>
        ) : (
          <div className="divide-y divide-line rounded-xl border border-line bg-white">
            {open.map((intervention) => (
              <article
                key={intervention.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-medium text-navy">
                      {intervention.equipment.reference} · {intervention.equipment.designation}
                    </h3>
                    <span className="inline-flex rounded-full bg-orange/10 px-2 py-0.5 text-xs font-medium text-navy">
                      {intervention.type === "PREVENTIVE" ? copy.preventive : copy.corrective}
                    </span>
                  </div>
                  <p className="text-sm text-grey">{intervention.description ?? "—"}</p>
                  <p className="text-xs text-grey">
                    {copy.reportedBy} {formatDate(intervention.date)}
                    {intervention.reportedBy ? ` · ${intervention.reportedBy.fullName}` : ""}
                  </p>
                </div>
                <div className="shrink-0 sm:pl-4">
                  <CloseInterventionButton
                    interventionId={intervention.id}
                    reference={intervention.equipment.reference}
                  />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

{(!onlyOpen) ? (
      <section aria-labelledby="record-title" className="mt-8">
        <h2 id="record-title" className="mb-3 text-lg font-semibold text-navy">
          {copy.record}
        </h2>
        <div className="rounded-xl border border-line bg-white p-5">
          <RecordInterventionForm equipment={equipment} />
        </div>
      </section>
) : null}

{(!onlyOpen) ? (
      <section aria-labelledby="closed-title" className="mt-8">
        <h2 id="closed-title" className="mb-3 text-lg font-semibold text-navy">
          {copy.closedTitle}
        </h2>
        {closed.length === 0 ? (
          <p className="rounded-xl border border-line bg-white p-6 text-center text-sm text-grey">
            {copy.closedEmpty}
          </p>
        ) : (
          <div className="divide-y divide-line rounded-xl border border-line bg-white">
            {closed.map((intervention) => (
              <article key={intervention.id} className="grid gap-2 p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-medium text-navy">
                      {intervention.equipment.reference} · {intervention.equipment.designation}
                    </h3>
                    <span className="inline-flex rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-grey">
                      {intervention.type === "PREVENTIVE" ? copy.preventive : copy.corrective}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-navy">{intervention.result ?? "—"}</p>
                  <p className="mt-1 text-xs text-grey">
                    {copy.technicianCol} : {intervention.technician ?? "—"} · {copy.costCol} :{" "}
                    {formatCost(intervention.cost)}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-grey">
                  {formatDate(intervention.closedAt ?? intervention.date)}
                </span>
              </article>
            ))}
          </div>
        )}
      </section>
) : null}
    </>
  );
}
