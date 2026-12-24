import { auth } from "@/auth";
import { app } from "@/lib/i18n/fr";
import { maintenancePlans as copy } from "@/lib/i18n/maintenance-plans";
import { prisma } from "@/lib/prisma";
import { can } from "@/lib/rbac";
import { listPlans } from "@/lib/services/maintenance-plans";
import { CreatePlanForm, PlanActions } from "./plan-actions";

export const dynamic = "force-dynamic";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC" });

function formatDate(value: Date | null) {
  return value ? dateFormat.format(value) : copy.never;
}

/** LIT-23 : maintenance préventive périodique (administrateur). */
export default async function PlansMaintenancePage() {
  const session = await auth();

  if (!can(session?.user.role, "intervention:manage")) {
    return (
      <div role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-navy">
        <p className="font-semibold">{app.accessDenied}</p>
        <p className="mt-1">{app.accessDeniedText}</p>
      </div>
    );
  }

  const [plans, equipment, openPreventive] = await Promise.all([
    listPlans(),
    prisma.equipment.findMany({
      where: { isArchived: false },
      orderBy: { designation: "asc" },
      select: { id: true, reference: true, designation: true },
    }),
    prisma.intervention.findMany({
      where: { type: "PREVENTIVE", status: "OPEN" },
      select: { equipmentId: true },
      distinct: ["equipmentId"],
    }),
  ]);
  const openTaskEquipment = new Set(openPreventive.map((row) => row.equipmentId));

  return (
    <div className="mx-auto max-w-4xl">
      <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
        {copy.eyebrow}
      </p>
      <h1 className="mt-1 text-3xl font-semibold text-navy">{copy.title}</h1>
      <p className="mt-1 text-grey">{copy.subtitle}</p>

      <section aria-labelledby="plans-title" className="mt-8">
        <h2 id="plans-title" className="mb-3 text-lg font-semibold text-navy">
          {copy.listTitle}
        </h2>
        {plans.length === 0 ? (
          <p className="rounded-xl border border-line bg-white p-6 text-center text-sm text-grey">
            {copy.listEmpty}
          </p>
        ) : (
          <div className="divide-y divide-line rounded-xl border border-line bg-white">
            {plans.map((plan) => (
              <article
                key={plan.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-medium text-navy">
                      {plan.equipment.reference} · {plan.equipment.designation}
                    </h3>
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        plan.due ? "bg-orange text-navy" : "bg-surface text-grey"
                      }`}
                    >
                      {plan.due ? copy.due : copy.upcoming}
                    </span>
                  </div>
                  <p className="text-sm text-grey">
                    Tous les {plan.intervalMonths} mois · {copy.lastDone} : {formatDate(plan.lastDoneAt)} ·{" "}
                    {copy.nextDue} : {formatDate(plan.nextDueAt)}
                  </p>
                  {openTaskEquipment.has(plan.equipmentId) ? (
                    <p className="text-xs font-medium text-navy">
                      {copy.taskOpen} · {copy.taskOpenHint}
                    </p>
                  ) : null}
                </div>
                <div className="shrink-0 sm:pl-4">
                  <PlanActions
                    planId={plan.id}
                    reference={plan.equipment.reference}
                    due={plan.due}
                  />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="create-plan-title" className="mt-8">
        <h2 id="create-plan-title" className="mb-3 text-lg font-semibold text-navy">
          {copy.createTitle}
        </h2>
        <div className="rounded-xl border border-line bg-white p-5">
          <p className="text-sm text-grey">{copy.createHint}</p>
          <div className="mt-4">
            <CreatePlanForm equipment={equipment} />
          </div>
        </div>
      </section>
    </div>
  );
}
