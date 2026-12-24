import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { ArrowLeftRight, Boxes, CalendarClock, ClipboardList, Tags, Users, Wrench } from "lucide-react";
import {
  accounts,
  app,
  components,
  loanValidation,
  maintenanceAdmin,
  referentials,
  requests,
  roleLabels,
} from "@/lib/i18n/fr";
import { maintenancePlans } from "@/lib/i18n/maintenance-plans";
import { can } from "@/lib/rbac";

/** Cadre des pages connectées : en-tête logo + filet, contenu sur fond surface. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session) redirect("/login");

  return (
    <>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link
            href="/"
            className="rounded-md focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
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
          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
            {can(session.user.role, "stock:read") ? (
              <Link
                href="/composants"
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-navy transition-colors hover:text-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
              >
                <Boxes size={16} aria-hidden />
                {components.nav}
              </Link>
            ) : null}
            {can(session.user.role, "loan:validate") ? (
              <Link
                href="/emprunts"
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-navy transition-colors hover:text-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
              >
                <ArrowLeftRight size={16} aria-hidden />
                {loanValidation.nav}
              </Link>
            ) : null}
            {can(session.user.role, "request:create") ? (
              <Link
                href="/demandes"
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-navy transition-colors hover:text-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
              >
                <ClipboardList size={16} aria-hidden />
                {requests.nav}
              </Link>
            ) : null}
            {can(session.user.role, "intervention:manage") ? (
              <Link
                href="/maintenance"
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-navy transition-colors hover:text-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
              >
                <Wrench size={16} aria-hidden />
                {maintenanceAdmin.nav}
              </Link>
            ) : null}
            {can(session.user.role, "equipment:write") ? (
              <Link
                href="/referentiels"
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-navy transition-colors hover:text-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
              >
                <Tags size={16} aria-hidden />
                {referentials.nav}
              </Link>
            ) : null}
            {can(session.user.role, "intervention:manage") ? (
              <Link
                href="/plans-maintenance"
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-navy transition-colors hover:text-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
              >
                <CalendarClock size={16} aria-hidden />
                {maintenancePlans.nav}
              </Link>
            ) : null}
            {can(session.user.role, "user:manage") ? (
              <Link
                href="/comptes"
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-navy transition-colors hover:text-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
              >
                <Users size={16} aria-hidden />
                {accounts.nav}
              </Link>
            ) : null}
            <span className="hidden text-sm text-grey sm:inline">{session.user.name}</span>
            <span className="hidden rounded bg-surface px-2 py-0.5 text-xs font-medium text-grey sm:inline">
              {roleLabels[session.user.role]}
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
                {app.signOut}
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:py-10">{children}</main>
    </>
  );
}
