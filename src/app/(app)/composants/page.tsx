import Link from "next/link";
import { auth } from "@/auth";
import { ExportActions } from "@/components/export-actions";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { listComponents } from "@/lib/services/components";
import { listReferentials } from "@/lib/services/referentials";
import { ComponentManager } from "./component-manager";

/** LIT-08 : l'inventaire des composants. Lecture pour l'équipe, écriture pour l'administrateur. */
export default async function ComponentsPage(props: PageProps<"/composants">) {
  const session = await auth();
  const { messages } = await getI18n();
  const { app, components: t } = messages;
  const { faible } = await props.searchParams;
  const onlyLow = faible === "1";

  if (!can(session?.user.role, "stock:read")) {
    return (
      <div role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-navy">
        <p className="font-semibold">{app.accessDenied}</p>
        <p className="mt-1">{app.accessDeniedText}</p>
      </div>
    );
  }

  const [rows, locations] = await Promise.all([
    listComponents(),
    can(session?.user.role, "stock:write") ? listReferentials("location") : Promise.resolve([]),
  ]);

  const lowStock = rows.filter((row) => row.isLowStock);
  const shown = onlyLow ? lowStock : rows;
  const canExport = can(session?.user.role, "export:read");

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
            {t.eyebrow}
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-navy">{t.title}</h1>
          <p className="mt-1 text-grey">{t.subtitle}</p>
          <p className="mt-2 text-sm text-grey">{t.count(shown.length)}</p>
          {onlyLow ? (
            <p role="status" className="mt-2 text-sm text-grey">
              {t.filtered}{" "}
              <Link href="/composants" className="rounded-sm font-medium text-navy underline underline-offset-4 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy">
                {t.filterAll}
              </Link>
            </p>
          ) : null}
        </div>
        {canExport ? (
          <ExportActions
            baseHref="/api/components/export"
            query={onlyLow ? { faible: "1" } : undefined}
          />
        ) : null}
      </div>

      {lowStock.length > 0 ? (
        <section
          role="status"
          aria-live="polite"
          className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-navy"
        >
          <p className="font-semibold">{t.alertTitle(lowStock.length)}</p>
          <p className="mt-1 text-sm">{t.alertHint}</p>
          <ul className="mt-2 list-inside list-disc text-sm">
            {lowStock.map((row) => (
              <li key={row.id}>
                {row.name} : {row.quantity} / {t.threshold} {row.minThreshold}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ComponentManager
        rows={shown}
        locations={locations
          .filter((location) => !location.isArchived)
          .map((location) => ({ id: location.id, name: location.name }))}
        canWrite={can(session?.user.role, "stock:write")}
      />
    </div>
  );
}
