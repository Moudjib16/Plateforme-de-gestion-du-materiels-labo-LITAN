import type { LoanStatus } from "@prisma/client";
import Link from "next/link";
import { auth } from "@/auth";
import { app, loanReturn, loanValidation as copy } from "@/lib/i18n/fr";
import { prisma } from "@/lib/prisma";
import { can } from "@/lib/rbac";
import { LoanValidationActions } from "./loan-validation";
import { ReturnLoanActions } from "./return-loan";

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<LoanStatus, string> = {
  PENDING: "En attente",
  APPROVED: "Validée",
  REJECTED: "Refusée",
  RETURNED: "Retournée",
  CANCELLED: "Annulée",
};

const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short" });

function range(start: Date, end: Date) {
  return `Du ${dateFormat.format(start)} au ${dateFormat.format(end)}`;
}

const badgeAttention =
  "inline-flex rounded-full bg-orange/10 px-2 py-0.5 text-xs font-medium text-navy";
const badgePositive = "inline-flex rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-navy";
const badgeNeutral = "inline-flex rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-grey";

/** LIT-11 : file de validation des demandes d'emprunt. */
export default async function EmpruntsPage(props: PageProps<"/emprunts">) {
  const session = await auth();
  const { statut } = await props.searchParams;
  const active = typeof statut === "string" ? statut : undefined;

  // Confort d'affichage : la seule vérité est le 403 de l'API.
  if (!can(session?.user.role, "loan:validate")) {
    return (
      <div role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-navy">
        <p className="font-semibold">{app.accessDenied}</p>
        <p className="mt-1">{app.accessDeniedText}</p>
      </div>
    );
  }

  // Un responsable d'équipe ne voit que les demandes de son équipe.
  const validator = await prisma.user.findUnique({
    where: { id: session!.user.id },
    select: { teamId: true },
  });
  const teamScope =
    session!.user.role === "TEAM_LEAD" ? { requester: { teamId: validator?.teamId ?? "" } } : {};

  const [pending, approved, decided] = await Promise.all([
    prisma.loan.findMany({
      where: { status: "PENDING", ...teamScope },
      orderBy: { createdAt: "asc" },
      include: {
        equipment: { select: { reference: true, designation: true } },
        requester: { select: { fullName: true } },
      },
    }),
    prisma.loan.findMany({
      where: { status: "APPROVED", ...teamScope },
      orderBy: { startDate: "asc" },
      include: {
        equipment: { select: { reference: true, designation: true } },
        requester: { select: { fullName: true } },
      },
    }),
    prisma.loan.findMany({
      where: { status: { in: ["REJECTED", "RETURNED"] }, ...teamScope },
      orderBy: { validatedAt: "desc" },
      take: 10,
      include: {
        equipment: { select: { reference: true, designation: true } },
        requester: { select: { fullName: true } },
      },
    }),
  ]);

  return (
    <>
      <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
        {copy.eyebrow}
      </p>
      <h1 className="mt-1 text-3xl font-semibold text-navy">{copy.title}</h1>
      <p className="mt-1 text-grey">{copy.subtitle}</p>

      {active ? (
        <p role="status" className="mt-3 text-sm text-grey">
          {copy.filtered} <Link href="/emprunts" className="rounded-sm font-medium text-navy underline underline-offset-4 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy">{copy.filterAll}</Link>
        </p>
      ) : null}
{(!active || active === "en-attente") ? (
      <section aria-labelledby="pending-title" className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="pending-title" className="text-lg font-semibold text-navy">
            {copy.pendingTitle}
          </h2>
          <span className={badgeNeutral}>{pending.length} en attente</span>
        </div>

        {pending.length === 0 ? (
          <p className="rounded-xl border border-line bg-white p-6 text-center text-grey">
            {copy.pendingEmpty}
          </p>
        ) : (
          <div className="divide-y divide-line rounded-xl border border-line bg-white">
            {pending.map((loan) => (
              <article
                key={loan.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-medium text-navy">{loan.equipment.designation}</h3>
                    <span className={badgeAttention}>{STATUS_LABELS[loan.status]}</span>
                  </div>
                  <p className="text-xs text-grey">
                    {loan.equipment.reference} · {range(loan.startDate, loan.endDate)}
                  </p>
                  <p className="text-sm text-grey">Demandeur : {loan.requester.fullName}</p>
                </div>
                <div className="shrink-0 sm:pl-4">
                  <LoanValidationActions
                    loanId={loan.id}
                    reference={loan.equipment.reference}
                    requester={loan.requester.fullName}
                  />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
) : null}

{(!active || active === "en-cours") ? (
      <section aria-labelledby="returns-title" className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="returns-title" className="text-lg font-semibold text-navy">
            {loanReturn.title}
          </h2>
          <span className={badgeNeutral}>{approved.length} à retourner</span>
        </div>
        <p className="mb-3 text-sm text-grey">{loanReturn.subtitle}</p>

        {approved.length === 0 ? (
          <p className="rounded-xl border border-line bg-white p-6 text-center text-grey">
            {loanReturn.empty}
          </p>
        ) : (
          <div className="divide-y divide-line rounded-xl border border-line bg-white">
            {approved.map((loan) => (
              <article
                key={loan.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <h3 className="font-medium text-navy">{loan.equipment.designation}</h3>
                  <p className="text-xs text-grey">
                    {loan.equipment.reference} · {range(loan.startDate, loan.endDate)}
                  </p>
                  <p className="text-sm text-grey">Demandeur : {loan.requester.fullName}</p>
                </div>
                <div className="shrink-0 sm:pl-4">
                  <ReturnLoanActions
                    loanId={loan.id}
                    reference={loan.equipment.reference}
                    designation={loan.equipment.designation}
                  />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
) : null}

{(!active || active === "historique") ? (
      <section aria-labelledby="decided-title" className="mt-8">
        <h2 id="decided-title" className="mb-3 text-lg font-semibold text-navy">
          {copy.decidedTitle}
        </h2>
        {decided.length === 0 ? (
          <p className="rounded-xl border border-line bg-white p-6 text-center text-grey">
            {copy.decidedEmpty}
          </p>
        ) : (
          <div className="divide-y divide-line rounded-xl border border-line bg-white">
            {decided.map((loan) => (
              <article
                key={loan.id}
                className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-medium text-navy">{loan.equipment.designation}</h3>
                    <span className={loan.status === "APPROVED" ? badgePositive : badgeNeutral}>
                      {STATUS_LABELS[loan.status]}
                    </span>
                  </div>
                  <p className="text-xs text-grey">
                    {loan.requester.fullName} · {range(loan.startDate, loan.endDate)}
                  </p>
                  {loan.rejectReason ? (
                    <p className="mt-1 text-sm text-navy">Motif : {loan.rejectReason}</p>
                  ) : null}
                  {loan.status === "RETURNED" && loan.returnCondition ? (
                    <p className="mt-1 text-sm text-navy">
                      {loanReturn.condition} :{" "}
                      {loan.returnCondition === "GOOD" ? loanReturn.good : loanReturn.broken}
                    </p>
                  ) : null}
                </div>
                {loan.validatedAt ? (
                  <span className="shrink-0 text-xs text-grey">
                    {dateFormat.format(loan.validatedAt)}
                  </span>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>
) : null}
    </>
  );
}
