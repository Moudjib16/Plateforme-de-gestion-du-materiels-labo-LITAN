import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Card, PageHeader } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [
    available,
    loaned,
    pendingLoans,
    lowStock,
    openInterventions,
    openRequests,
  ] = await Promise.all([
    prisma.equipment.count({ where: { status: "AVAILABLE", isArchived: false } }),
    prisma.equipment.count({ where: { status: "LOANED" } }),
    prisma.loan.count({ where: { status: "PENDING" } }),
    prisma.component.count({ where: { quantity: { lte: prisma.component.fields.minThreshold } } }),
    prisma.intervention.count({ where: { status: "OPEN" } }),
    prisma.request.count({ where: { status: { in: ["PENDING", "APPROVED", "IN_PROGRESS"] } } }),
  ]);

  const cards = [
    { label: "Matériel disponible", value: available, href: "/materiel?status=AVAILABLE" },
    { label: "Matériel emprunté", value: loaned, href: "/materiel?status=LOANED" },
    { label: "Emprunts en attente", value: pendingLoans, href: "/emprunts?status=PENDING" },
    { label: "Stocks faibles", value: lowStock, href: "/stock?low=1" },
    { label: "Pannes ouvertes", value: openInterventions, href: "/maintenance?status=OPEN" },
    { label: "Demandes ouvertes", value: openRequests, href: "/demandes" },
  ];

  return (
    <>
      <PageHeader
        title="Tableau de bord"
        subtitle="Vue d'ensemble du laboratoire LITAN."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <Link key={card.label} href={card.href} className="group">
            <Card className="p-5 transition-colors group-hover:border-orange">
              <p className="text-sm text-grey">{card.label}</p>
              <p className="mt-2 text-3xl font-semibold text-navy">{card.value}</p>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
