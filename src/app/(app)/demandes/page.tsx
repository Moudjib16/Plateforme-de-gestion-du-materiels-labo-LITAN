import { redirect } from "next/navigation";
import type { RequestStatus, RequestType } from "@prisma/client";
import { auth } from "@/auth";
import { can } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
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
import { RequestForm, TransitionButtons } from "./request-actions";

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<RequestStatus, string> = {
  PENDING: "En attente",
  APPROVED: "Approuvée",
  IN_PROGRESS: "En cours",
  DELIVERED: "Livrée",
  REJECTED: "Refusée",
};

const STATUS_TONES: Record<RequestStatus, "neutral" | "attention" | "positive"> = {
  PENDING: "attention",
  APPROVED: "positive",
  IN_PROGRESS: "attention",
  DELIVERED: "positive",
  REJECTED: "neutral",
};

const TYPE_LABELS: Record<RequestType, string> = {
  NEW_EQUIPMENT: "Nouveau matériel",
  REPLENISHMENT: "Réapprovisionnement",
};

const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short" });

export default async function DemandesPage() {
  const session = await auth();
  if (!session) redirect("/login");

  // ADMIN et TEAM_LEAD voient toutes les demandes et les font avancer.
  const managesAll = can(session.user.role, "request:transition");

  const requests = await prisma.request.findMany({
    where: managesAll ? {} : { requesterId: session.user.id },
    include: {
      requester: { select: { id: true, fullName: true } },
      component: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <>
      <PageHeader
        title="Demandes"
        subtitle={
          managesAll
            ? "Toutes les demandes internes du laboratoire."
            : "Vos demandes internes et leur avancement."
        }
      />

      <div className="grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
        <Card className="p-5">
          <RequestForm />
        </Card>

        {requests.length === 0 ? (
          <EmptyState
            title="Aucune demande pour le moment."
            hint={
              managesAll
                ? "Les demandes déposées par l'équipe apparaîtront ici."
                : "Déposez votre première demande avec le formulaire."
            }
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-hidden">
              <table className={`${tableClass} table-fixed`}>
                <thead className="bg-surface">
                  <tr>
                    <th className={`${thClass} w-24`}>Déposée le</th>
                    <th className={thClass}>Objet</th>
                    <th className={`${thClass} hidden w-36 md:table-cell`}>Type</th>
                    <th className={`${thClass} hidden w-14 text-right sm:table-cell`}>Qté</th>
                    <th className={`${thClass} w-28`}>Statut</th>
                    {managesAll ? <th className={`${thClass} hidden w-36 lg:table-cell`}>Demandeur</th> : null}
                    {managesAll ? (
                      <th className={`${thClass} w-36`}>
                        <span className="sr-only">Actions</span>
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {requests.map((request) => (
                    <tr key={request.id} className={rowClass}>
                      <td className={`${tdClass} whitespace-nowrap`}>
                        {dateFormat.format(request.createdAt)}
                      </td>
                      <td className={tdClass}>
                        <span className="font-medium">{request.itemLabel}</span>
                        <span className="mt-0.5 line-clamp-2 block text-xs text-grey">
                          {request.justification}
                        </span>
                        {request.component ? (
                          <span className="mt-0.5 block text-xs text-grey">
                            Composant : {request.component.name}
                          </span>
                        ) : null}
                      </td>
                      <td className={`${tdClass} hidden md:table-cell`}>{TYPE_LABELS[request.type]}</td>
                      <td className={`${tdClass} hidden text-right font-mono sm:table-cell`}>{request.quantity}</td>
                      <td className={tdClass}>
                        <Badge tone={STATUS_TONES[request.status]}>
                          {STATUS_LABELS[request.status]}
                        </Badge>
                      </td>
                      {managesAll ? (
                        <td className={`${tdClass} hidden truncate lg:table-cell`}>
                          {request.requester.fullName}
                        </td>
                      ) : null}
                      {managesAll ? (
                        <td className={tdClass}>
                          <TransitionButtons
                            id={request.id}
                            itemLabel={request.itemLabel}
                            status={request.status}
                          />
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
