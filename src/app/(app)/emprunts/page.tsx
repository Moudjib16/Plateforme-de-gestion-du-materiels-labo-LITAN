import type { LoanStatus } from "@prisma/client";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  rowClass,
  tableClass,
  tdClass,
  thClass,
} from "@/components/ui/primitives";
import { prisma } from "@/lib/prisma";
import { can } from "@/lib/rbac";
import { listLoans } from "@/lib/services/loans";
import { LoanActions, RequestLoanForm } from "./loan-actions";

export const dynamic = "force-dynamic";

const TABS = [
  { value: "PENDING", label: "En attente" },
  { value: "APPROVED", label: "Validés" },
  { value: "RETURNED", label: "Retournés" },
] as const satisfies readonly { value: LoanStatus; label: string }[];

const STATUS_LABEL: Record<LoanStatus, string> = {
  PENDING: "En attente",
  APPROVED: "Validé",
  REJECTED: "Refusé",
  RETURNED: "Retourné",
  CANCELLED: "Annulé",
};

const STATUS_TONE: Record<LoanStatus, "neutral" | "attention" | "positive"> = {
  PENDING: "attention",
  APPROVED: "positive",
  REJECTED: "neutral",
  RETURNED: "neutral",
  CANCELLED: "neutral",
};

const EMPTY: Record<(typeof TABS)[number]["value"], { title: string; hint: string }> = {
  PENDING: {
    title: "Aucune demande en attente",
    hint: "Les nouvelles demandes apparaîtront ici pour validation.",
  },
  APPROVED: {
    title: "Aucun emprunt validé",
    hint: "Un emprunt validé s'affiche ici jusqu'à son retour.",
  },
  RETURNED: {
    title: "Aucun retour enregistré",
    hint: "L'historique des retours s'affichera ici.",
  },
};

const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short" });

export default async function LoansPage(props: PageProps<"/emprunts">) {
  const session = await auth();
  if (!session) redirect("/login");
  if (!can(session.user.role, "loan:request")) notFound();

  const rawStatus = (await props.searchParams).status;
  const statusParam = typeof rawStatus === "string" ? rawStatus : undefined;
  const tab = TABS.find((item) => item.value === statusParam) ?? TABS[0];

  const seesAll = can(session.user.role, "loan:validate");
  const canValidate = can(session.user.role, "loan:validate");
  const canReturn = can(session.user.role, "loan:return");

  // ponytail: 100 lignes par onglet ; ajouter des liens de pagination au-delà.
  const [{ items: loans, total }, equipment] = await Promise.all([
    listLoans(
      { page: 1, pageSize: 100, skip: 0, take: 100 },
      { status: tab.value, requesterId: seesAll ? undefined : session.user.id },
    ),
    prisma.equipment.findMany({
      where: { status: "AVAILABLE", isArchived: false },
      select: { id: true, designation: true, reference: true },
      orderBy: { designation: "asc" },
      take: 100,
    }),
  ]);

  const showActions = canValidate || canReturn;

  return (
    <>
      <PageHeader
        title="Emprunts"
        subtitle="Demandes, validations et retours du matériel du laboratoire."
      />

      <RequestLoanForm equipment={equipment} />

      <nav aria-label="Filtrer les emprunts par statut" className="mb-4 flex flex-wrap gap-1">
        {TABS.map((item) => {
          const active = item.value === tab.value;
          return (
            <Link
              key={item.value}
              href={`/emprunts?status=${item.value}`}
              aria-current={active ? "page" : undefined}
              className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-orange/10 text-navy"
                  : "text-grey hover:bg-surface hover:text-navy"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {loans.length === 0 ? (
        <EmptyState title={EMPTY[tab.value].title} hint={EMPTY[tab.value].hint} />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-hidden">
            <table className={`${tableClass} table-fixed`}>
              <caption className="sr-only">Liste des emprunts — {tab.label}</caption>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>
                    Matériel
                  </th>
                  <th scope="col" className={`${thClass} hidden md:table-cell`}>
                    Demandeur
                  </th>
                  <th scope="col" className={`${thClass} hidden lg:table-cell`}>
                    Période
                  </th>
                  <th scope="col" className={thClass}>
                    Statut
                  </th>
                  {showActions ? (
                    <th scope="col" className={thClass}>
                      <span className="sr-only">Actions</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {loans.map((loan) => (
                  <tr key={loan.id} className={rowClass}>
                    <td className={tdClass}>
                      <span className="font-medium">{loan.equipment.designation}</span>
                      <span className="block font-mono text-xs text-grey">
                        {loan.equipment.reference}
                      </span>
                    </td>
                    <td className={`${tdClass} hidden truncate md:table-cell`}>{loan.requester.fullName}</td>
                    <td className={`${tdClass} hidden whitespace-nowrap lg:table-cell`}>
                      <time dateTime={loan.startDate.toISOString()}>
                        {dateFormat.format(loan.startDate)}
                      </time>{" "}
                      –{" "}
                      <time dateTime={loan.endDate.toISOString()}>
                        {dateFormat.format(loan.endDate)}
                      </time>
                    </td>
                    <td className={tdClass}>
                      <Badge tone={STATUS_TONE[loan.status]}>{STATUS_LABEL[loan.status]}</Badge>
                      {loan.rejectReason ? (
                        <span className="mt-1 block max-w-56 text-xs text-grey">
                          Motif : {loan.rejectReason}
                        </span>
                      ) : null}
                    </td>
                    {showActions ? (
                      <td className={tdClass}>
                        <LoanActions
                          loanId={loan.id}
                          status={loan.status}
                          canValidate={canValidate}
                          canReturn={canReturn}
                        />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {total > loans.length ? (
            <p className="border-t border-line px-3 py-2 text-xs text-grey">
              {loans.length} emprunts affichés sur {total}.
            </p>
          ) : null}
        </Card>
      )}
    </>
  );
}
