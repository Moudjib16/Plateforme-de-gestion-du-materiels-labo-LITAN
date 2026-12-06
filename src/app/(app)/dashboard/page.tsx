import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  Boxes,
  ClipboardList,
  Package,
  Wrench,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { actionLabel, entityLabel } from "@/lib/audit-labels";
import { Badge, Card, PageHeader } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short" });

export default async function DashboardPage() {
  const [available, loaned, pendingLoans, lowStock, openInterventions, openRequests, loans, activity] =
    await Promise.all([
      prisma.equipment.count({ where: { status: "AVAILABLE", isArchived: false } }),
      prisma.equipment.count({ where: { status: "LOANED" } }),
      prisma.loan.count({ where: { status: "PENDING" } }),
      prisma.component.count({ where: { quantity: { lte: prisma.component.fields.minThreshold } } }),
      prisma.intervention.count({ where: { status: "OPEN" } }),
      prisma.request.count({ where: { status: { in: ["PENDING", "APPROVED", "IN_PROGRESS"] } } }),
      prisma.loan.findMany({
        where: { status: "PENDING" },
        orderBy: { createdAt: "desc" },
        take: 4,
        include: {
          equipment: { select: { designation: true, reference: true } },
          requester: { select: { fullName: true } },
        },
      }),
      prisma.auditLog.findMany({ where: { action: { not: "LOGIN" } }, orderBy: { createdAt: "desc" }, take: 6 }),
    ]);

  const cards = [
    { label: "Matériel disponible", value: available, href: "/materiel?status=AVAILABLE", icon: Package, filled: true },
    { label: "Matériel emprunté", value: loaned, href: "/materiel?status=LOANED", icon: ArrowLeftRight },
    { label: "Emprunts en attente", value: pendingLoans, href: "/emprunts?status=PENDING", icon: ArrowLeftRight },
    { label: "Stocks faibles", value: lowStock, href: "/stock?low=1", icon: Boxes },
    { label: "Pannes ouvertes", value: openInterventions, href: "/maintenance?status=OPEN", icon: Wrench },
    { label: "Demandes ouvertes", value: openRequests, href: "/demandes", icon: ClipboardList },
  ];

  return (
    <>
      <PageHeader title="Tableau de bord" subtitle="Vue d'ensemble du laboratoire LİTAN." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} href={card.href} className="group">
              <div
                className={`h-full rounded-xl border p-5 transition-colors ${
                  card.filled
                    ? "border-navy bg-navy"
                    : "border-line bg-white group-hover:border-orange"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className={`text-sm ${card.filled ? "text-white/70" : "text-grey"}`}>
                    {card.label}
                  </p>
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-full ${
                      card.filled ? "bg-white/10 text-white" : "bg-surface text-grey group-hover:text-orange"
                    }`}
                  >
                    {card.filled ? (
                      <ArrowUpRight size={16} aria-hidden />
                    ) : (
                      <Icon size={16} aria-hidden />
                    )}
                  </span>
                </div>
                <p className={`mt-3 text-3xl font-semibold ${card.filled ? "text-white" : "text-navy"}`}>
                  {card.value}
                </p>
                <p className={`mt-1 text-xs ${card.filled ? "text-white/60" : "text-grey"}`}>
                  Voir la liste
                </p>
              </div>
            </Link>
          );
        })}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-navy">Emprunts en attente</h2>
            <Link href="/emprunts?status=PENDING" className="text-xs font-medium text-orange hover:underline">
              Tout voir
            </Link>
          </div>
          {loans.length === 0 ? (
            <p className="mt-4 text-sm text-grey">Aucune demande en attente.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {loans.map((loan) => (
                <li key={loan.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-navy">{loan.equipment.designation}</p>
                    <p className="truncate text-xs text-grey">
                      {loan.requester.fullName} · {dateFormat.format(loan.startDate)} →{" "}
                      {dateFormat.format(loan.endDate)}
                    </p>
                  </div>
                  <Badge tone="attention">En attente</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-navy">Dernières actions</h2>
            <Link href="/journal" className="text-xs font-medium text-orange hover:underline">
              Journal
            </Link>
          </div>
          {activity.length === 0 ? (
            <p className="mt-4 text-sm text-grey">Aucune activité récente.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {activity.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-navy">{actionLabel(entry.action)}</p>
                    <p className="truncate text-xs text-grey">
                      {entityLabel(entry.entityType)}
                      {entry.entityId ? ` · ${entry.entityId.slice(0, 8)}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-grey">
                    {dateFormat.format(entry.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {lowStock > 0 ? (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-orange bg-orange/10 p-4 text-sm text-navy">
          <AlertTriangle size={18} aria-hidden className="shrink-0 text-orange" />
          <p>
            {lowStock} composant{lowStock > 1 ? "s" : ""} sous le seuil minimal.{" "}
            <Link href="/stock?low=1" className="font-medium text-orange underline">
              Réapprovisionner
            </Link>
          </p>
        </div>
      ) : null}
    </>
  );
}
