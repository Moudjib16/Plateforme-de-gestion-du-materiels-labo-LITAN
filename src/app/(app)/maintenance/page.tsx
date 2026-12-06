import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { can } from "@/lib/rbac";
import { duePlans } from "@/lib/services/maintenance";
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
import { MaintenanceActions } from "./maintenance-actions";

export const dynamic = "force-dynamic";

const dateFormat = new Intl.DateTimeFormat("fr-FR");

function formatDate(value: Date | null) {
  return value ? dateFormat.format(value) : "—";
}

function formatCost(value: unknown) {
  return value === null || value === undefined
    ? "—"
    : Number(value).toLocaleString("fr-FR", { minimumFractionDigits: 2 });
}

const equipmentSelect = { select: { reference: true, designation: true } } as const;

export default async function MaintenancePage() {
  const session = await auth();
  if (!session || !can(session.user.role, "maintenance:report")) redirect("/dashboard");

  const [open, closed, plans, equipment] = await Promise.all([
    prisma.intervention.findMany({
      where: { status: "OPEN" },
      orderBy: { date: "asc" },
      include: { equipment: equipmentSelect },
    }),
    prisma.intervention.findMany({
      where: { status: "CLOSED" },
      orderBy: { closedAt: "desc" },
      take: 20,
      include: { equipment: equipmentSelect },
    }),
    prisma.maintenancePlan.findMany({
      where: { isActive: true },
      orderBy: { nextDueAt: "asc" },
      include: { equipment: equipmentSelect },
    }),
    prisma.equipment.findMany({
      where: { isArchived: false },
      orderBy: { designation: "asc" },
      select: { id: true, reference: true, designation: true },
    }),
  ]);

  const dueIds = new Set(duePlans(plans, new Date()).map((plan) => plan.id));

  return (
    <>
      <PageHeader
        title="Maintenance"
        subtitle="Pannes déclarées, interventions et entretiens préventifs du laboratoire."
      />

      <div className="space-y-8">
        <section aria-labelledby="open-title">
          <h2 id="open-title" className="mb-3 text-lg font-semibold text-navy">
            Interventions ouvertes
          </h2>
          {open.length === 0 ? (
            <EmptyState
              title="Aucune intervention ouverte"
              hint="Signalez une panne ci-dessous pour en ouvrir une."
            />
          ) : (
            <Card className="overflow-hidden">
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th scope="col" className={thClass}>Matériel</th>
                    <th scope="col" className={thClass}>Description</th>
                    <th scope="col" className={thClass}>Signalée le</th>
                    <th scope="col" className={thClass}>Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {open.map((intervention) => (
                    <tr key={intervention.id} className={rowClass}>
                      <td className={tdClass}>
                        <span className="font-medium">{intervention.equipment.reference}</span>
                        <span className="block text-xs text-grey">
                          {intervention.equipment.designation}
                        </span>
                      </td>
                      <td className={tdClass}>{intervention.description ?? "—"}</td>
                      <td className={tdClass}>{formatDate(intervention.date)}</td>
                      <td className={tdClass}>
                        <Badge tone="attention">Ouverte</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </section>

        <section aria-labelledby="plans-title">
          <h2 id="plans-title" className="mb-3 text-lg font-semibold text-navy">
            Plans préventifs
          </h2>
          {plans.length === 0 ? (
            <EmptyState
              title="Aucun plan préventif"
              hint="Créez un plan pour suivre les entretiens périodiques."
            />
          ) : (
            <Card className="overflow-hidden">
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th scope="col" className={thClass}>Matériel</th>
                    <th scope="col" className={thClass}>Intervalle</th>
                    <th scope="col" className={thClass}>Dernier entretien</th>
                    <th scope="col" className={thClass}>Prochaine échéance</th>
                  </tr>
                </thead>
                <tbody>
                  {plans.map((plan) => (
                    <tr key={plan.id} className={rowClass}>
                      <td className={tdClass}>
                        <span className="font-medium">{plan.equipment.reference}</span>
                        <span className="block text-xs text-grey">
                          {plan.equipment.designation}
                        </span>
                      </td>
                      <td className={tdClass}>{plan.intervalMonths} mois</td>
                      <td className={tdClass}>{formatDate(plan.lastDoneAt)}</td>
                      <td className={tdClass}>
                        {formatDate(plan.nextDueAt)}{" "}
                        {dueIds.has(plan.id) ? (
                          <Badge tone="attention">À planifier</Badge>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </section>

        <section aria-labelledby="closed-title">
          <h2 id="closed-title" className="mb-3 text-lg font-semibold text-navy">
            Interventions clôturées
          </h2>
          {closed.length === 0 ? (
            <EmptyState
              title="Aucune intervention clôturée"
              hint="L'historique des interventions terminées apparaîtra ici."
            />
          ) : (
            <Card className="overflow-hidden">
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th scope="col" className={thClass}>Matériel</th>
                    <th scope="col" className={thClass}>Type</th>
                    <th scope="col" className={thClass}>Résultat</th>
                    <th scope="col" className={thClass}>Intervenant</th>
                    <th scope="col" className={thClass}>Coût</th>
                    <th scope="col" className={thClass}>Clôturée le</th>
                  </tr>
                </thead>
                <tbody>
                  {closed.map((intervention) => (
                    <tr key={intervention.id} className={rowClass}>
                      <td className={tdClass}>
                        <span className="font-medium">{intervention.equipment.reference}</span>
                        <span className="block text-xs text-grey">
                          {intervention.equipment.designation}
                        </span>
                      </td>
                      <td className={tdClass}>
                        {intervention.type === "PREVENTIVE" ? "Préventive" : "Corrective"}
                      </td>
                      <td className={tdClass}>{intervention.result ?? "—"}</td>
                      <td className={tdClass}>{intervention.technician ?? "—"}</td>
                      <td className={`${tdClass} text-right`}>{formatCost(intervention.cost)}</td>
                      <td className={tdClass}>{formatDate(intervention.closedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </section>

        <section aria-labelledby="actions-title">
          <h2 id="actions-title" className="mb-3 text-lg font-semibold text-navy">
            Enregistrer
          </h2>
          <MaintenanceActions
            equipment={equipment}
            openInterventions={open.map((intervention) => ({
              id: intervention.id,
              label: `${intervention.equipment.reference} — ${intervention.equipment.designation} (${formatDate(intervention.date)})`,
            }))}
            canManage={can(session.user.role, "intervention:manage")}
          />
        </section>
      </div>
    </>
  );
}
