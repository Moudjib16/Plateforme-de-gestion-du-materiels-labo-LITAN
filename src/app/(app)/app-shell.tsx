"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  Bell,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ScrollText,
  Search,
  Settings,
  Users,
  Warehouse,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";

type NavItem = { href: string; label: string; icon: LucideIcon };
type NavGroup = { label: string; items: NavItem[] };

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Gestion",
    items: [
      { href: "/dashboard", label: "Tableau de bord", icon: LayoutDashboard },
      { href: "/materiel", label: "Matériel", icon: Package },
      { href: "/stock", label: "Stock", icon: Warehouse },
      { href: "/emprunts", label: "Emprunts", icon: ArrowLeftRight },
      { href: "/demandes", label: "Demandes", icon: ClipboardList },
      { href: "/maintenance", label: "Maintenance", icon: Wrench },
    ],
  },
  {
    label: "Administration",
    items: [
      { href: "/journal", label: "Journal", icon: ScrollText },
      { href: "/admin/users", label: "Comptes", icon: Users },
      { href: "/admin/referentiels", label: "Référentiels", icon: Settings },
    ],
  },
];

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrateur",
  TEAM_LEAD: "Chef d'équipe",
  MEMBER: "Membre",
  ASSOCIATE: "Associé",
  GUEST: "Invité",
};

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "Lİ"
  );
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
  user,
  allowedHrefs,
  signOut,
  children,
}: {
  user: { name: string; role: string };
  allowedHrefs: string[];
  signOut: () => Promise<void>;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => allowedHrefs.includes(item.href)),
  })).filter((group) => group.items.length > 0);

  const current = groups.flatMap((group) => group.items).find((item) => isActive(pathname, item.href));

  useEffect(() => {
    if (!drawerOpen) return;
    closeButtonRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  const sidebar = (onNavigate?: () => void) => (
    <>
      <nav aria-label="Navigation principale" className="flex-1 overflow-y-auto">
        {groups.map((group) => (
          <div key={group.label} className="pt-5 first:pt-4">
            <h2 className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-grey">
              {group.label}
            </h2>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={onNavigate}
                      className={`group relative flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy ${
                        active ? "bg-surface text-navy" : "text-grey hover:bg-surface hover:text-navy"
                      }`}
                    >
                      {active ? (
                        <span aria-hidden="true" className="absolute left-0 h-5 w-[3px] rounded-full bg-orange" />
                      ) : null}
                      <Icon aria-hidden="true" size={18} strokeWidth={1.75} className="shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="mt-4 flex items-center gap-3 border-t border-line pt-4">
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-semibold text-white"
        >
          {initials(user.name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-navy">{user.name}</p>
          <p className="truncate text-xs text-grey">{ROLE_LABELS[user.role] ?? user.role}</p>
        </div>
        <form action={signOut}>
          <button
            type="submit"
            aria-label="Déconnexion"
            title="Déconnexion"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-grey transition-colors hover:bg-surface hover:text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
          >
            <LogOut aria-hidden="true" size={18} strokeWidth={1.75} />
          </button>
        </form>
      </div>
    </>
  );

  return (
    <div className="min-h-svh bg-surface lg:p-4">
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-navy focus:ring-2 focus:ring-navy"
      >
        Aller au contenu
      </a>

      <div className="mx-auto flex min-h-svh w-full max-w-[1440px] gap-4 lg:min-h-[calc(100svh-2rem)]">
        {/* Sidebar desktop — 260 px, fixe dans la coquille */}
        <aside className="sticky top-4 hidden h-[calc(100svh-2rem)] w-[260px] min-w-[260px] max-w-[260px] shrink-0 flex-col rounded-2xl border border-line bg-white px-4 py-5 lg:flex">
          <Link href="/dashboard" className="mb-4 flex items-center px-2">
            <Image
              src="/brand/logo-horizontal.svg"
              alt="LİTAN"
              width={103}
              height={32}
              priority
              className="h-8 w-auto"
            />
          </Link>
          {sidebar()}
        </aside>

        {/* Tiroir mobile — même contenu, état client */}
        {drawerOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button
              type="button"
              aria-label="Fermer la navigation"
              onClick={() => setDrawerOpen(false)}
              className="absolute inset-0 h-full w-full bg-navy/40"
            />
            <div
              id="nav-mobile"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation"
              className="absolute inset-y-0 left-0 flex w-[280px] max-w-[85vw] flex-col bg-white px-4 py-5"
            >
              <div className="mb-2 flex items-center justify-between">
                <Link href="/dashboard" onClick={() => setDrawerOpen(false)}>
                  <Image
                    src="/brand/logo-horizontal.svg"
                    alt="LİTAN"
                    width={103}
                    height={32}
                    className="h-8 w-auto"
                  />
                </Link>
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Fermer"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-grey hover:bg-surface hover:text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
                >
                  <X aria-hidden="true" size={20} />
                </button>
              </div>
              {sidebar(() => setDrawerOpen(false))}
            </div>
          </div>
        ) : null}

        {/* Colonne contenu */}
        <div className="flex min-w-0 flex-1 flex-col bg-white lg:rounded-2xl lg:border lg:border-line">
          <div className="rounded-none border-b border-line px-4 py-3 md:px-6 lg:rounded-t-2xl">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Ouvrir la navigation"
                aria-expanded={drawerOpen}
                aria-controls="nav-mobile"
                className="-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-grey hover:bg-surface hover:text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy lg:hidden"
              >
                <Menu aria-hidden="true" size={20} />
              </button>

              <nav aria-label="Fil d'Ariane" className="hidden min-w-0 shrink items-center md:flex">
                <ol className="flex items-center gap-1.5 text-sm text-grey">
                  <li>
                    <Link
                      href="/dashboard"
                      className="rounded px-1 py-0.5 hover:text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
                    >
                      LİTAN
                    </Link>
                  </li>
                  {current ? (
                    <>
                      <li aria-hidden="true">
                        <ChevronRight size={14} />
                      </li>
                      <li aria-current="page" className="truncate font-medium text-navy">
                        {current.label}
                      </li>
                    </>
                  ) : null}
                </ol>
              </nav>

              <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-1.5 md:flex-none">
                <form action="/materiel" method="get" className="relative w-full min-w-0 max-w-sm">
                  <Search
                    aria-hidden="true"
                    size={16}
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-grey"
                  />
                  <label htmlFor="recherche-globale" className="sr-only">
                    Rechercher dans LİTAN
                  </label>
                  <input
                    id="recherche-globale"
                    name="search"
                    type="search"
                    placeholder="Rechercher un matériel…"
                    className="h-10 w-full rounded-lg border border-grey bg-surface pr-3 pl-9 text-sm text-navy placeholder:text-grey focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-navy focus-visible:outline-hidden"
                  />
                  <kbd
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded border border-line bg-white px-1.5 font-mono text-[11px] leading-5 text-grey sm:block"
                  >
                    ⌘K
                  </kbd>
                </form>

                <button
                  type="button"
                  aria-label="Aide"
                  className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-lg text-grey hover:bg-surface hover:text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy sm:inline-flex"
                >
                  <CircleHelp aria-hidden="true" size={18} strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  aria-label="Notifications"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-grey hover:bg-surface hover:text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
                >
                  <Bell aria-hidden="true" size={18} strokeWidth={1.75} />
                </button>
                <div className="ml-1 hidden items-center gap-2.5 sm:flex">
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-navy text-xs font-semibold text-white"
                  >
                    {initials(user.name)}
                  </span>
                  <span className="hidden leading-tight lg:block">
                    <span className="block text-sm font-medium text-navy">{user.name}</span>
                    <span className="block text-xs text-grey">
                      {ROLE_LABELS[user.role] ?? user.role}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          <main id="contenu" className="flex-1 px-4 py-6 md:px-8 md:py-8">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
