import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { can, type Permission } from "@/lib/rbac";
import { AppShell } from "./app-shell";

const NAV: { href: string; permission?: Permission }[] = [
  { href: "/dashboard" },
  { href: "/emprunts", permission: "loan:request" },
  { href: "/demandes", permission: "request:create" },
  { href: "/materiel", permission: "equipment:read" },
  { href: "/stock", permission: "stock:read" },
  { href: "/maintenance", permission: "maintenance:report" },
  { href: "/journal", permission: "audit:read" },
  { href: "/admin/users", permission: "user:manage" },
  { href: "/admin/referentiels", permission: "equipment:write" },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session) redirect("/login");

  const allowedHrefs = NAV.filter(
    (item) => !item.permission || can(session.user.role, item.permission),
  ).map((item) => item.href);

  return (
    <AppShell
      user={{ name: session.user.name ?? "Utilisateur", role: session.user.role }}
      allowedHrefs={allowedHrefs}
      signOut={async () => {
        "use server";
        await signOut({ redirectTo: "/login" });
      }}
    >
      {children}
    </AppShell>
  );
}
