import Link from "next/link";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { auth } from "@/auth";
import { can } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { parsePagination } from "@/lib/pagination";
import { isLowStock } from "@/lib/services/stock";
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  buttonClass,
  inputClass,
  labelClass,
  rowClass,
  tableClass,
  tdClass,
  thClass,
} from "@/components/ui/primitives";
import { CreateComponentForm } from "./stock-forms";

export const dynamic = "force-dynamic";

export default async function StockPage(props: PageProps<"/stock">) {
  const session = await auth();
  if (!session) redirect("/login");
  if (!can(session.user.role, "stock:read")) redirect("/dashboard");

  const searchParams = await props.searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (typeof value === "string") params.set(key, value);
  }

  const { page, pageSize, skip, take } = parsePagination(params);
  const search = (params.get("search") ?? "").trim();
  const low = params.get("low") === "1";

  const where: Prisma.ComponentWhereInput = {};
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { type: { contains: search, mode: "insensitive" } },
    ];
  }
  if (low) where.quantity = { lte: prisma.component.fields.minThreshold };

  const [items, total] = await Promise.all([
    prisma.component.findMany({
      where,
      include: { location: { select: { name: true } } },
      orderBy: { name: "asc" },
      skip,
      take,
    }),
    prisma.component.count({ where }),
  ]);

  const canWrite = can(session.user.role, "stock:write");
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  function pageHref(target: number) {
    const next = new URLSearchParams(params);
    next.set("page", String(target));
    return `/stock?${next.toString()}`;
  }

  return (
    <>
      <PageHeader title="Stock" subtitle="Composants et consommables du laboratoire." />

      <Card className="mb-6 p-4">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1">
            <label htmlFor="stock-search" className={labelClass}>
              Rechercher
            </label>
            <input
              id="stock-search"
              name="search"
              defaultValue={search}
              placeholder="Nom ou type"
              className={inputClass}
            />
          </div>
          <label className="flex h-11 items-center gap-2 text-sm text-navy">
            <input
              type="checkbox"
              name="low"
              value="1"
              defaultChecked={low}
              className="h-4 w-4 accent-orange"
            />
            Stocks faibles uniquement
          </label>
          <button type="submit" className={buttonClass("secondary")}>
            Filtrer
          </button>
        </form>
      </Card>

      {canWrite ? (
        <Card className="mb-6 p-5">
          <CreateComponentForm />
        </Card>
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          title={
            search || low
              ? "Aucun composant ne correspond à ce filtre."
              : "Aucun composant en stock."
          }
          hint={
            search || low
              ? "Modifiez la recherche ou retirez le filtre des stocks faibles."
              : "Ajoutez un composant pour suivre ses entrées et sorties."
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-hidden">
            <table className={`${tableClass} table-fixed`}>
              <caption className="sr-only">Composants en stock</caption>
              <thead className="bg-surface">
                <tr>
                  <th scope="col" className={thClass}>
                    Composant
                  </th>
                  <th scope="col" className={`${thClass} hidden md:table-cell`}>
                    Type
                  </th>
                  <th scope="col" className={`${thClass} text-right`}>
                    Quantité
                  </th>
                  <th scope="col" className={`${thClass} hidden text-right sm:table-cell`}>
                    Seuil
                  </th>
                  <th scope="col" className={`${thClass} hidden lg:table-cell`}>
                    Emplacement
                  </th>
                  {canWrite ? (
                    <th scope="col" className={thClass}>
                      Mouvement
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className={rowClass}>
                    <td className={tdClass}>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/stock/${item.id}`}
                          className="font-medium text-navy underline-offset-4 hover:underline"
                        >
                          {item.name}
                        </Link>
                        {isLowStock(item.quantity, item.minThreshold) ? (
                          <Badge tone="attention">Seuil bas</Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className={`${tdClass} hidden md:table-cell`}>{item.type}</td>
                    <td className={`${tdClass} text-right font-mono`}>{item.quantity}</td>
                    <td className={`${tdClass} hidden text-right font-mono sm:table-cell`}>{item.minThreshold}</td>
                    <td className={`${tdClass} hidden lg:table-cell`}>{item.location?.name ?? "—"}</td>
                    {canWrite ? (
                      <td className={tdClass}>
                        <Link
                          href={`/stock/${item.id}`}
                          className="inline-flex h-9 items-center rounded-md border border-line bg-white px-3 text-xs font-medium text-navy transition-colors hover:border-orange hover:text-orange"
                        >
                          Mouvements
                        </Link>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {totalPages > 1 ? (
        <nav
          aria-label="Pagination"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-grey"
        >
          <span>
            Page {page} sur {totalPages} · {total} composant{total > 1 ? "s" : ""}
          </span>
          <div className="flex gap-2">
            {page > 1 ? (
              <Link href={pageHref(page - 1)} className={buttonClass("secondary")}>
                Précédent
              </Link>
            ) : null}
            {page < totalPages ? (
              <Link href={pageHref(page + 1)} className={buttonClass("secondary")}>
                Suivant
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}
    </>
  );
}
