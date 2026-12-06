import { redirect } from "next/navigation";
import type { RequestStatus, RequestType } from "@prisma/client";
import { auth } from "@/auth";
import { can } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { TransitionButtons } from "./request-actions";
import { NewRequestButton } from "./new-request";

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
        action={<NewRequestButton />}
        subtitle={
          managesAll
            ? "Toutes les demandes internes du laboratoire."
            : "Vos demandes internes et leur avancement."
        }
      />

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
          <Card className="divide-y divide-line">
            <div className="flex items-center justify-between px-4 py-3">
              <h2 className="text-sm font-medium text-grey">
                {requests.length} demande{requests.length > 1 ? "s" : ""}
              </h2>
            </div>
            {requests.map((request) => (
              <article
                key={request.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-medium text-navy">{request.itemLabel}</h3>
                    <Badge tone={STATUS_TONES[request.status]}>
                      {STATUS_LABELS[request.status]}
                    </Badge>
                  </div>
                  <p className="line-clamp-2 text-sm text-grey">{request.justification}</p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-grey">
                    <span>{TYPE_LABELS[request.type]}</span>
                    <span>Qté {request.quantity}</span>
                    <span>{dateFormat.format(request.createdAt)}</span>
                    {managesAll ? <span>{request.requester.fullName}</span> : null}
                    {request.component ? <span>Composant : {request.component.name}</span> : null}
                  </div>
                </div>
                {managesAll ? (
                  <div className="shrink-0 sm:pl-4">
                    <TransitionButtons
                      id={request.id}
                      itemLabel={request.itemLabel}
                      status={request.status}
                    />
                  </div>
                ) : null}
              </article>
            ))}
        </Card>
      )}
    </>
  );
}
