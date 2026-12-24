import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { auth } from "@/auth";
import { intlLocales } from "@/lib/i18n/config";
import { getI18n } from "@/lib/i18n/server";
import { parsePagination } from "@/lib/pagination";
import { can } from "@/lib/rbac";
import { getEquipment, getEquipmentFormOptions } from "@/lib/services/equipment";
import { listEquipmentHistory } from "@/lib/services/equipment-history";
import { isLoanable, listEquipmentLoans } from "@/lib/services/loans";
import { listOpenInterventions } from "@/lib/services/maintenance";
import { ApiError } from "@/lib/errors";
import { EquipmentForm } from "../equipment-form";
import { AssignmentForm } from "./assignment-form";
import { DetailActions } from "./detail-actions";
import { HistorySection } from "./history-section";
import { LoanForm } from "./loan-form";
import { ReportFailureForm } from "./report-failure-form";

/** LIT-05 : la fiche reste accessible une fois le matériel archivé, sinon l'historique serait perdu. */
export default async function EquipmentPage(props: PageProps<"/materiel/[id]">) {
  const session = await auth();
  const { locale, messages } = await getI18n();
  const {
    equipmentAssignment,
    equipmentDetail,
    equipmentFields,
    equipmentForm,
    equipmentLabel,
    equipmentStatusLabels,
    loanStatusLabels,
    loans,
    maintenance,
  } = messages;
  const [{ id }, searchParams] = await Promise.all([props.params, props.searchParams]);
  const rawHistoryPage = Array.isArray(searchParams.historyPage)
    ? searchParams.historyPage[0]
    : searchParams.historyPage;
  const historyParams = new URLSearchParams();
  if (rawHistoryPage) historyParams.set("page", rawHistoryPage);
  historyParams.set("pageSize", "10");
  const historyPagination = parsePagination(historyParams);

  const equipment = await getEquipment(id).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });

  const canWrite = can(session?.user.role, "equipment:write");
  const canPrintQr = can(session?.user.role, "equipment:qr");
  const canAssign = can(session?.user.role, "equipment:assign");
  // LIT-10 : un invité lit la fiche mais ne voit ni périodes ni formulaire (aucun historique).
  const canRequestLoan = session ? can(session.user.role, "loan:request") : false;
  const canViewHistory = can(session?.user.role, "equipment:history");
  const canExport = can(session?.user.role, "export:read");
  const canReport = session ? can(session.user.role, "maintenance:report") : false;

  const [loanInfo, options, history, openInterventions] = await Promise.all([
    canRequestLoan && session && !equipment.isArchived
      ? listEquipmentLoans(equipment.id, session.user.id)
      : Promise.resolve(null),
    // Un matériel archivé se restaure d'abord ; le formulaire disparaît ensuite.
    (canWrite || canAssign) && !equipment.isArchived
      ? getEquipmentFormOptions()
      : Promise.resolve(null),
    canViewHistory
      ? listEquipmentHistory(equipment.id, historyPagination)
      : Promise.resolve(null),
    canReport && !equipment.isArchived
      ? listOpenInterventions(equipment.id)
      : Promise.resolve(null),
  ]);
  const date = new Intl.DateTimeFormat(intlLocales[locale], { timeZone: "UTC" }).format;

  const holderDisplay =
    equipment.currentUser?.fullName ??
    (equipment.assignedTeam
      ? equipmentDetail.teamHolder(equipment.assignedTeam.name)
      : equipmentDetail.none);

  const rows: { label: string; value: string }[] = [
    { label: equipmentFields.reference, value: equipment.reference },
    { label: equipmentFields.categoryId, value: equipment.category.name },
    { label: equipmentFields.supplierId, value: equipment.supplier?.name ?? equipmentDetail.none },
    { label: equipmentFields.locationId, value: equipment.location?.name ?? equipmentDetail.none },
    { label: equipmentFields.status, value: equipmentStatusLabels[equipment.status] },
    {
      label: equipmentFields.currentUserId,
      value: holderDisplay,
    },
    {
      label: equipmentFields.acquisitionDate,
      value: equipment.acquisitionDate
        ? date(new Date(equipment.acquisitionDate))
        : equipmentDetail.none,
    },
  ];

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href="/catalogue"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-medium text-navy underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
      >
        <ArrowLeft size={16} aria-hidden />
        {equipmentDetail.back}
      </Link>

      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
            {equipmentDetail.eyebrow}
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-navy">{equipment.designation}</h1>
          <p className="mt-1 font-mono text-sm text-grey">{equipment.reference}</p>
        </div>
        {canWrite || canPrintQr ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {canPrintQr ? (
              <Link
                href={`/etiquette/${equipment.id}`}
                className="inline-flex h-11 items-center gap-1.5 rounded-md border border-line bg-white px-4 text-base font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
              >
                <Printer size={16} aria-hidden />
                {equipmentLabel.printLink}
              </Link>
            ) : null}
            {canWrite ? (
              <DetailActions
                id={equipment.id}
                reference={equipment.reference}
                archived={equipment.isArchived}
              />
            ) : null}
          </div>
        ) : null}
      </div>

      {equipment.isArchived ? (
        <p role="status" className="mt-6 rounded-md border-l-4 border-orange bg-orange/10 p-4 text-navy">
          {equipmentDetail.archivedNotice}
        </p>
      ) : null}

      <section className="mt-6 rounded-xl border border-line bg-white p-5">
        <h2 className="text-lg font-semibold text-navy">{equipmentDetail.detailTitle}</h2>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          {rows.map((row) => (
            <div key={row.label}>
              <dt className="text-sm text-grey">{row.label}</dt>
              <dd className="text-navy">{row.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-sm text-grey">{equipmentFields.notes}</p>
          <p className="mt-1 text-navy">{equipment.notes ?? equipmentDetail.noNote}</p>
        </div>
      </section>

      {canReport && !equipment.isArchived ? (
        <section className="mt-6 rounded-xl border border-line bg-white p-5">
          <p className="text-sm font-medium uppercase tracking-wide text-grey">
            {maintenance.eyebrow}
          </p>
          <h2 className="mt-1 text-lg font-semibold text-navy">{maintenance.reportTitle}</h2>
          <p className="mt-1 text-sm text-grey">{maintenance.reportSubtitle}</p>

          {equipment.status === "BROKEN" ? (
            <>
              <p
                role="status"
                className="mt-4 rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
              >
                {maintenance.brokenNotice}
              </p>
              {openInterventions && openInterventions.length > 0 ? (
                <ul className="mt-4 space-y-2 text-sm text-navy">
                  {openInterventions.map((intervention) => (
                    <li key={intervention.id} className="rounded-md border border-line p-3">
                      <p>{intervention.description ?? maintenance.noOpenIntervention}</p>
                      <p className="mt-1 text-xs text-grey">
                        {maintenance.reportedOn(
                          date(new Date(intervention.date)),
                          intervention.reportedBy?.fullName ?? "—",
                        )}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : (
            <ReportFailureForm equipmentId={equipment.id} />
          )}
        </section>
      ) : null}

      {loanInfo ? (
        <section className="mt-6 rounded-xl border border-line bg-white p-5">
          <p className="text-sm font-medium uppercase tracking-wide text-grey">{loans.eyebrow}</p>
          <h2 className="mt-1 text-lg font-semibold text-navy">{loans.title}</h2>
          <p className="mt-1 text-sm text-grey">{loans.subtitle}</p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="text-base font-semibold text-navy">{loans.reservedTitle}</h3>
              {loanInfo.reserved.length === 0 ? (
                <p className="mt-1 text-sm text-grey">{loans.reservedEmpty}</p>
              ) : (
                <ul className="mt-1 space-y-1 text-sm text-navy">
                  {loanInfo.reserved.map((loan) => (
                    <li key={loan.id}>
                      {loans.range(date(new Date(loan.startDate)), date(new Date(loan.endDate)))}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="text-base font-semibold text-navy">{loans.pendingTitle}</h3>
              {loanInfo.pending.length === 0 ? (
                <p className="mt-1 text-sm text-grey">{loans.pendingEmpty}</p>
              ) : (
                <ul className="mt-1 space-y-1 text-sm text-navy">
                  {loanInfo.pending.map((loan) => (
                    <li key={loan.id} className="flex flex-wrap items-center gap-2">
                      <span>
                        {loans.range(date(new Date(loan.startDate)), date(new Date(loan.endDate)))}
                      </span>
                      <span className="inline-block whitespace-nowrap rounded-full bg-orange px-2 py-0.5 text-xs font-medium text-navy">
                        {loanStatusLabels.PENDING}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {isLoanable(equipment) ? (
            <LoanForm equipmentId={equipment.id} reference={equipment.reference} />
          ) : (
            <p className="mt-4 rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy">
              {loans.notLoanable}
            </p>
          )}
        </section>
      ) : null}

      {canAssign && !equipment.isArchived && options ? (
        <section className="mt-6 rounded-xl border border-line bg-white p-5">
          <p className="text-sm font-medium uppercase tracking-wide text-grey">
            {equipmentAssignment.eyebrow}
          </p>
          <h2 className="mt-1 text-lg font-semibold text-navy">{equipmentAssignment.title}</h2>
          <p className="mt-1 text-sm text-grey">{equipmentAssignment.subtitle}</p>
          <AssignmentForm
            equipmentId={equipment.id}
            status={equipment.status}
            currentUser={equipment.currentUser}
            assignedTeam={equipment.assignedTeam}
            users={options.users}
            teams={options.teams}
          />
        </section>
      ) : null}

      {history ? (
        <HistorySection
          equipmentId={equipment.id}
          items={history.items}
          total={history.total}
          page={historyPagination.page}
          pageSize={historyPagination.pageSize}
          canExport={canExport}
        />
      ) : null}

      {canWrite && options ? (
        <section className="mt-6 rounded-xl border border-line bg-white p-5">
          <h2 className="text-lg font-semibold text-navy">{equipmentDetail.editTitle}</h2>
          <p className="mt-1 text-sm text-grey">{equipmentDetail.editSubtitle}</p>

          {options.categories.length === 0 ? (
            <p
              role="alert"
              className="mt-4 rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
            >
              {equipmentForm.noCategory}
            </p>
          ) : (
            <EquipmentForm
              options={options}
              cancelHref={`/materiel/${equipment.id}`}
              equipment={{
                id: equipment.id,
                designation: equipment.designation,
                reference: equipment.reference,
                categoryId: equipment.categoryId,
                categoryName: equipment.category.name,
                supplierId: equipment.supplierId,
                supplierName: equipment.supplier?.name ?? null,
                acquisitionDate: equipment.acquisitionDate
                  ? new Date(equipment.acquisitionDate).toISOString().slice(0, 10)
                  : null,
                locationId: equipment.locationId,
                locationName: equipment.location?.name ?? null,
                status: equipment.status,
                currentUserId: equipment.currentUserId,
                currentUserName: equipment.currentUser?.fullName ?? null,
                assignedTeamId: equipment.assignedTeamId,
                assignedTeamName: equipment.assignedTeam?.name ?? null,
                notes: equipment.notes,
              }}
            />
          )}
        </section>
      ) : null}
    </div>
  );
}
