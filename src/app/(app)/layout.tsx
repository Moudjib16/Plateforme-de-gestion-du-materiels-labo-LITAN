import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { can, type Permission } from "@/lib/rbac";
import { NavLink } from "@/components/ui/nav-link";

const NAV: { href: string; label: string; permission?: Permission }[] = [
  { href: "/dashboard", label: "Tableau de bord" },
  { href: "/materiel", label: "Matériel", permission: "equipment:read" },
  { href: "/stock", label: "Stock", permission: "stock:read" },
  { href: "/emprunts", label: "Emprunts", permission: "loan:request" },
  { href: "/maintenance", label: "Maintenance", permission: "maintenance:report" },
  { href: "/demandes", label: "Demandes", permission: "request:create" },
  { href: "/journal", label: "Journal", permission: "audit:read" },
  { href: "/admin/users", label: "Comptes", permission: "user:manage" },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session) redirect("/login");

  const items = NAV.filter((item) => !item.permission || can(session.user.role, item.permission));

  return (
    <div className="min-h-svh bg-surface">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <Link href="/dashboard" className="shrink-0">
            <Image
              src="/brand/logo-horizontal.svg"
              alt="LİTAN"
              width={103}
              height={32}
              priority
              className="h-8 w-auto"
            />
          </Link>

          <nav className="order-3 flex w-full gap-1 overflow-x-auto pb-1 sm:order-2 sm:w-auto sm:flex-1 sm:justify-center sm:overflow-visible sm:pb-0">
            {items.map((item) => (
              <NavLink key={item.href} href={item.href}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="order-2 ml-auto flex items-center gap-3 sm:order-3">
            <span className="hidden text-sm text-grey md:inline">
              {session.user.name} · {session.user.role}
            </span>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/login" });
              }}
            >
              <button
                type="submit"
                className="rounded-md border border-line px-3 py-1.5 text-sm font-medium text-navy transition-colors hover:border-orange hover:text-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
              >
                Déconnexion
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
