import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { ArrowLeftRight, Boxes, ClipboardList, ScrollText, Tags, Users, Wrench } from "lucide-react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { MobileMenu } from "./mobile-menu";

/** Cadre des pages connectées : en-tête logo + filet, contenu sur fond surface. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session) redirect("/login");

  const { messages } = await getI18n();
  const {
    accounts,
    app,
    components,
    journal,
    loanValidation,
    maintenanceAdmin,
    referentials,
    requests,
    roleLabels,
  } = messages;
  const { role, name } = session.user;
  const links = (
    [
      { permission: "stock:read", href: "/composants", label: components.nav, Icon: Boxes },
      { permission: "loan:validate", href: "/emprunts", label: loanValidation.nav, Icon: ArrowLeftRight },
      { permission: "request:create", href: "/demandes", label: requests.nav, Icon: ClipboardList },
      { permission: "intervention:manage", href: "/maintenance", label: maintenanceAdmin.nav, Icon: Wrench },
      { permission: "equipment:write", href: "/referentiels", label: referentials.nav, Icon: Tags },
      { permission: "audit:read", href: "/journal", label: journal.nav, Icon: ScrollText },
      { permission: "user:manage", href: "/comptes", label: accounts.nav, Icon: Users },
    ] as const
  )
    .filter(({ permission }) => can(role, permission))
    .map(({ href, label, Icon }) => (
      <Link
        key={href}
        href={href}
        className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-base font-medium text-navy transition-colors hover:bg-surface focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy xl:text-sm"
      >
        <Icon size={16} aria-hidden className="xl:hidden" />
        {label}
      </Link>
    ));
  const roleBadge = (
    <span className="whitespace-nowrap rounded bg-surface px-2 py-0.5 text-xs font-medium text-grey">
      {roleLabels[role]}
    </span>
  );
  const signOutForm = (
    <form
      action={async () => {
        "use server";
        await signOut({ redirectTo: "/login" });
      }}
    >
      <button
        type="submit"
        className="h-11 whitespace-nowrap rounded-md border border-line px-3 text-base font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy xl:text-sm"
      >
        {app.signOut}
      </button>
    </form>
  );

  return (
    <>
      <header className="relative border-b border-line bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2">
          <Link
            href="/"
            className="flex h-11 shrink-0 items-center rounded-md focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
          >
            <Image
              src="/brand/logo-horizontal.svg"
              alt="LİTAN"
              width={128}
              height={32}
              priority
              className="h-8 w-auto"
            />
          </Link>

          <MobileMenu label={app.menu}>
            {links.length > 0 ? (
              <nav aria-label={app.mainNav} className="grid grid-cols-2 gap-1">
                {links}
              </nav>
            ) : null}
            <div className="mt-2 flex items-center justify-between gap-3 border-t border-line pt-3">
              <p className="min-w-0 text-sm text-grey">
                <span className="mr-2 break-words">{name}</span>
                {roleBadge}
              </p>
              <div className="flex items-center gap-2">
                <LanguageSwitcher />
                {signOutForm}
              </div>
            </div>
          </MobileMenu>

          <div className="hidden min-w-0 items-center gap-2 xl:flex">
            {links.length > 0 ? (
              <nav aria-label={app.mainNav} className="flex items-center gap-1">
                {links}
              </nav>
            ) : null}
            <span className="max-w-48 truncate text-sm text-grey">{name}</span>
            {roleBadge}
            <LanguageSwitcher />
            {signOutForm}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:py-10">{children}</main>
    </>
  );
}
