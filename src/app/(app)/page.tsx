import Link from "next/link";
import { auth } from "@/auth";
import { dashboard as t, equipmentStatusLabels, roleLabels } from "@/lib/i18n/fr";
import { can } from "@/lib/rbac";
import { dashboardCounts } from "@/lib/services/dashboard";
import { ensureDuePreventiveInterventions } from "@/lib/services/maintenance-plans";

const modules = [
  {
    title: "Inventaire",
    text: "Matériel, catégories, emplacements, fournisseurs.",
    sprint: "S1",
    href: "/catalogue",
  },
  { title: "Emprunts", text: "Demandes, validation, retours et affectations.", sprint: "S2" },
  { title: "Maintenance", text: "Pannes, réparations, plans préventifs.", sprint: "S3" },
  { title: "Pilotage", text: "Tableau de bord, journal, exports.", sprint: "S4" },
];

const card =
  "rounded-xl border border-line bg-white p-5 transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy";

/** LIT-22 : le tableau de bord de l'administrateur. Chaque compteur est un lien vers la liste filtrée. */
export default async function Home() {
  // Session garantie par le layout (app).
  const session = await auth();
  const user = session?.user;

  if (can(user?.role, "dashboard:read")) {
    // LIT-23 : une échéance préventive devient une tâche au chargement du tableau de bord.
    await ensureDuePreventiveInterventions();
    const counts = await dashboardCounts();
    const activity = [
      { counter: counts.loansInProgress, label: t.loansInProgress },
      { counter: counts.lowStock, label: t.lowStock },
      { counter: counts.openRequests, label: t.openRequests },
      { counter: counts.openBreakdowns, label: t.openBreakdowns },
    ];

    return (
      <>
        <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
          {t.eyebrow}
        </p>
        <h1 className="mt-1 text-3xl font-semibold text-navy">{t.title}</h1>
        <p className="mt-2 text-grey">{t.subtitle}</p>

        <section aria-labelledby="equipment-title" className="mt-8">
          <h2 id="equipment-title" className="text-lg font-semibold text-navy">
            {t.equipmentTitle}
          </h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {counts.equipmentByStatus.map((counter) => (
              <Link key={counter.key} href={counter.href} className={card}>
                <p className="text-sm text-grey">
                  {equipmentStatusLabels[counter.key as keyof typeof equipmentStatusLabels]}
                </p>
                <p className="mt-1 text-3xl font-semibold text-navy">{counter.count}</p>
              </Link>
            ))}
          </div>
        </section>

        <section aria-labelledby="activity-title" className="mt-8">
          <h2 id="activity-title" className="text-lg font-semibold text-navy">
            {t.activityTitle}
          </h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {activity.map(({ counter, label }) => (
              <Link key={counter.key} href={counter.href} className={card}>
                <p className="text-sm text-grey">{label}</p>
                <p className="mt-1 text-3xl font-semibold text-navy">{counter.count}</p>
              </Link>
            ))}
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
        Tableau de bord
      </p>
      <h1 className="mt-1 text-3xl font-semibold text-navy">Gestion du matériel</h1>
      <p className="mt-2 text-grey">
        Connecté en tant que <strong className="text-navy">{user?.name}</strong>{" "}
        {user ? (
          <span className="rounded bg-surface px-2 py-0.5 text-xs font-medium text-grey">
            {roleLabels[user.role]}
          </span>
        ) : null}
      </p>

      <section className="mt-8 grid gap-4 sm:grid-cols-2">
        {modules.map((module) => {
          const content = (
            <>
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-navy">{module.title}</h2>
                <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-grey">
                  {module.sprint}
                </span>
              </div>
              <p className="mt-2 text-sm text-grey">{module.text}</p>
            </>
          );
          return module.href ? (
            <Link key={module.title} href={module.href} className={card}>
              {content}
            </Link>
          ) : (
            <article key={module.title} className="rounded-xl border border-line bg-white p-5">
              {content}
            </article>
          );
        })}
      </section>
    </>
  );
}
