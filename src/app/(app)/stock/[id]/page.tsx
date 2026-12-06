import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { auth } from "@/auth";
import { can } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { isLowStock } from "@/lib/services/stock";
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
import { MovementForm } from "../stock-forms";

export const dynamic = "force-dynamic";

const dateFormatter = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short" });
const dateTimeFormatter = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "short",
  timeStyle: "short",
});

export default async function ComponentPage(props: PageProps<"/stock/[id]">) {
  const session = await auth();
  if (!session) redirect("/login");
  if (!can(session.user.role, "stock:read")) redirect("/dashboard");

  const { id } = await props.params;

  const component = await prisma.component.findUnique({
    where: { id },
    include: {
      location: { select: { name: true } },
      movements: {
        orderBy: { date: "desc" },
        include: { user: { select: { fullName: true } } },
      },
    },
  });

  if (!component) notFound();

  const canWrite = can(session.user.role, "stock:write");
  const low = isLowStock(component.quantity, component.minThreshold);

  return (
    <>
      <div className="mb-4">
        <Link
          href="/stock"
          className="inline-flex items-center gap-2 text-sm text-grey hover:text-navy"
        >
          <ArrowLeft size={16} aria-hidden />
          Retour au stock
        </Link>
      </div>

      <PageHeader
        title={component.name}
        subtitle={`${component.type} · Emplacement : ${component.location?.name ?? "non renseigné"}`}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone={low ? "attention" : "neutral"}>
          {low ? "Seuil bas" : "Stock suffisant"}
        </Badge>
        <span className="text-sm text-grey">
          {low
            ? "La quantité est au seuil d'alerte ou en dessous."
            : "La quantité est au-dessus du seuil d'alerte."}
        </span>
      </div>

      <Card className="mb-6 p-5">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <dt className="text-sm text-grey">Quantité</dt>
            <dd className="mt-1 font-mono text-2xl font-semibold text-navy">
              {component.quantity}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-grey">Seuil d&apos;alerte</dt>
            <dd className="mt-1 font-mono text-2xl font-semibold text-navy">
              {component.minThreshold}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-grey">Emplacement</dt>
            <dd className="mt-1 text-navy">{component.location?.name ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-sm text-grey">Entré le</dt>
            <dd className="mt-1 text-navy">{dateFormatter.format(component.entryDate)}</dd>
          </div>
        </dl>
      </Card>

      {canWrite ? (
        <Card className="mb-6 p-5">
          <h2 className="mb-4 text-lg font-semibold text-navy">Enregistrer un mouvement</h2>
          <MovementForm componentId={component.id} />
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
          <h2 className="text-lg font-semibold text-navy">Historique des mouvements</h2>
          <span className="text-sm text-grey">
            {component.movements.length} mouvement{component.movements.length > 1 ? "s" : ""}
          </span>
        </div>

        {component.movements.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="Aucun mouvement."
              hint="Les entrées et sorties enregistrées apparaîtront ici."
            />
          </div>
        ) : (
          <div className="overflow-hidden">
            <table className={tableClass}>
              <caption className="sr-only">
                Historique des mouvements de {component.name}
              </caption>
              <thead className="bg-surface">
                <tr>
                  <th scope="col" className={thClass}>
                    Date
                  </th>
                  <th scope="col" className={thClass}>
                    Type
                  </th>
                  <th scope="col" className={`${thClass} text-right`}>
                    Quantité
                  </th>
                  <th scope="col" className={thClass}>
                    Par
                  </th>
                  <th scope="col" className={thClass}>
                    Note
                  </th>
                </tr>
              </thead>
              <tbody>
                {component.movements.map((movement) => (
                  <tr key={movement.id} className={rowClass}>
                    <td className={tdClass}>
                      <time dateTime={movement.date.toISOString()}>
                        {dateTimeFormatter.format(movement.date)}
                      </time>
                    </td>
                    <td className={tdClass}>
                      <Badge tone={movement.type === "IN" ? "positive" : "neutral"}>
                        {movement.type === "IN" ? "Entrée" : "Sortie"}
                      </Badge>
                    </td>
                    <td className={`${tdClass} text-right font-mono`}>
                      {movement.type === "IN" ? "+" : "−"}
                      {movement.quantity}
                    </td>
                    <td className={tdClass}>{movement.user.fullName}</td>
                    <td className={tdClass}>{movement.note ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
