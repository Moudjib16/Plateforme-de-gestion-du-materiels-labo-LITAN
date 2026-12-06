import Link from "next/link";
import { auth } from "@/auth";
import { roleLabels } from "@/lib/i18n/fr";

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

export default async function Home() {
  // Session garantie par le layout (app).
  const session = await auth();
  const user = session?.user;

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
            <Link
              key={module.title}
              href={module.href}
              className="rounded-xl border border-line bg-white p-5 transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
            >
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
