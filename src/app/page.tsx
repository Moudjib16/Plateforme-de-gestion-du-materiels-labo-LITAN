import Image from "next/image";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";

const modules = [
  { title: "Inventaire", text: "Matériel, catégories, emplacements, fournisseurs.", sprint: "S1" },
  { title: "Emprunts", text: "Demandes, validation, retours et affectations.", sprint: "S2" },
  { title: "Maintenance", text: "Pannes, réparations, plans préventifs.", sprint: "S3" },
  { title: "Pilotage", text: "Tableau de bord, journal, exports.", sprint: "S4" },
];

export default async function Home() {
  const session = await auth();
  if (!session) redirect("/login");

  return (
    <>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Image
            src="/brand/logo-horizontal.svg"
            alt="LİTAN"
            width={128}
            height={32}
            priority
            className="h-8 w-auto"
          />
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-grey sm:inline">{session.user.name}</span>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/login" });
              }}
            >
              <button
                type="submit"
                className="rounded-md border border-line px-3 py-1.5 text-sm font-medium text-navy transition-colors hover:border-orange hover:text-orange focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy"
              >
                Déconnexion
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10">
        <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
          Tableau de bord
        </p>
        <h1 className="mt-1 text-3xl font-semibold text-navy">Gestion du matériel</h1>
        <p className="mt-2 text-grey">
          Connecté en tant que <strong className="text-navy">{session.user.name}</strong>{" "}
          <span className="rounded bg-surface px-2 py-0.5 text-xs font-medium text-grey">
            {session.user.role}
          </span>
        </p>

        <section className="mt-8 grid gap-4 sm:grid-cols-2">
          {modules.map((module) => (
            <article key={module.title} className="rounded-xl border border-line bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-navy">{module.title}</h2>
                <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-grey">
                  {module.sprint}
                </span>
              </div>
              <p className="mt-2 text-sm text-grey">{module.text}</p>
            </article>
          ))}
        </section>

        <p className="mt-8 text-sm text-grey">
          Squelette prêt — les modules arrivent sprint par sprint. Voir{" "}
          <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs text-navy">
            docs/ARCHITECTURE.md
          </code>
          .
        </p>
      </main>
    </>
  );
}
