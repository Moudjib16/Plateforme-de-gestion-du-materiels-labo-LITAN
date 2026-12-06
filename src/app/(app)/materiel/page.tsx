import type { Prisma } from "@prisma/client";
import Image from "next/image";
import Link from "next/link";
import { auth } from "@/auth";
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
import { prisma } from "@/lib/prisma";
import { Select } from "@/components/ui/select";
import { can } from "@/lib/rbac";
import {
  EQUIPMENT_STATUSES,
  listEquipmentQuerySchema,
  type EquipmentStatusValue,
} from "@/lib/validation/equipment";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<EquipmentStatusValue, string> = {
  AVAILABLE: "Disponible",
  LOANED: "Emprunté",
  ASSIGNED: "Affecté",
  MAINTENANCE: "Maintenance",
  BROKEN: "En panne",
  ARCHIVED: "Archivé",
};

function statusTone(status: EquipmentStatusValue): "neutral" | "attention" | "positive" {
  if (status === "AVAILABLE") return "positive";
  if (status === "ASSIGNED") return "neutral";
  return "attention";
}

type SearchParams = Record<string, string | string[] | undefined>;
type Props = { searchParams: Promise<SearchParams> };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function MaterielPage({ searchParams }: Props) {
  const session = await auth();
  const params = await searchParams;

  const parsed = listEquipmentQuerySchema.safeParse({
    page: first(params.page) || undefined,
    pageSize: first(params.pageSize) || undefined,
    search: first(params.search) || undefined,
    categoryId: first(params.categoryId) || undefined,
    status: first(params.status) || undefined,
    locationId: first(params.locationId) || undefined,
  });
  const query = parsed.success
    ? parsed.data
    : { page: 1, pageSize: 20, search: undefined, categoryId: undefined, status: undefined, locationId: undefined };

  const where: Prisma.EquipmentWhereInput = { isArchived: false };
  if (query.categoryId) where.categoryId = query.categoryId;
  if (query.status) where.status = query.status;
  if (query.locationId) where.locationId = query.locationId;
  if (query.search) {
    where.OR = [
      { designation: { contains: query.search, mode: "insensitive" } },
      { reference: { contains: query.search, mode: "insensitive" } },
    ];
  }

  const [items, total, categories, locations] = await Promise.all([
    prisma.equipment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        id: true,
        reference: true,
        designation: true,
        status: true,
        imageUrl: true,
        category: { select: { name: true } },
        location: { select: { name: true } },
        currentUser: { select: { fullName: true } },
        assignedTeam: { select: { name: true } },
      },
    }),
    prisma.equipment.count({ where }),
    prisma.category.findMany({ where: { isArchived: false }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.location.findMany({ where: { isArchived: false }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  const canWrite = can(session?.user.role, "equipment:write");
  const totalPages = Math.max(1, Math.ceil(total / query.pageSize));

  function hrefForPage(page: number) {
    const next = new URLSearchParams();
    if (query.search) next.set("search", query.search);
    if (query.categoryId) next.set("categoryId", query.categoryId);
    if (query.status) next.set("status", query.status);
    if (query.locationId) next.set("locationId", query.locationId);
    if (page > 1) next.set("page", String(page));
    const qs = next.toString();
    return qs ? `/materiel?${qs}` : "/materiel";
  }

  return (
    <>
      <PageHeader
        title="Matériel"
        subtitle={`${total} matériel${total > 1 ? "s" : ""} dans le catalogue.`}
        action={
          canWrite ? (
            <div className="flex flex-wrap gap-2">
              <Link href="/admin/referentiels" className={buttonClass("secondary")}>
                Référentiels
              </Link>
              <Link href="/materiel/nouveau" className={buttonClass("primary")}>
                Nouveau matériel
              </Link>
            </div>
          ) : undefined
        }
      />

      <Card className="mb-6 p-4">
        <form method="get" role="search" className="flex flex-wrap items-end gap-3">
          <div className="min-w-52 flex-1">
            <label htmlFor="filter-search" className={labelClass}>
              Rechercher
            </label>
            <input
              id="filter-search"
              name="search"
              type="search"
              defaultValue={query.search ?? ""}
              placeholder="Référence ou désignation"
              className={`mt-1 ${inputClass}`}
            />
          </div>

          <div>
            <label htmlFor="filter-category" className={labelClass}>
              Catégorie
            </label>
            <div className="mt-1">
              <Select
                id="filter-category"
                name="categoryId"
                options={categories.map((category) => ({ value: category.id, label: category.name }))}
                defaultValue={query.categoryId ?? ""}
                placeholder="Toutes"
              />
            </div>
          </div>

          <div>
            <label htmlFor="filter-status" className={labelClass}>
              Statut
            </label>
            <div className="mt-1">
              <Select
                id="filter-status"
                name="status"
                options={EQUIPMENT_STATUSES.filter((status) => status !== "ARCHIVED").map((status) => ({
                  value: status,
                  label: STATUS_LABEL[status],
                }))}
                defaultValue={query.status ?? ""}
                placeholder="Tous"
              />
            </div>
          </div>

          <div>
            <label htmlFor="filter-location" className={labelClass}>
              Emplacement
            </label>
            <div className="mt-1">
              <Select
                id="filter-location"
                name="locationId"
                options={locations.map((location) => ({ value: location.id, label: location.name }))}
                defaultValue={query.locationId ?? ""}
                placeholder="Tous"
              />
            </div>
          </div>

          <button type="submit" className={buttonClass("secondary")}>
            Filtrer
          </button>
          <Link href="/materiel" className={buttonClass("secondary")}>
            Réinitialiser
          </Link>
        </form>
      </Card>

      {items.length === 0 ? (
        <EmptyState
          title="Aucun matériel"
          hint={
            query.search || query.categoryId || query.status || query.locationId
              ? "Aucun résultat pour ces filtres. Modifiez la recherche."
              : "Le catalogue est vide. Ajoutez le premier matériel."
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-hidden">
            <table className={tableClass}>
              <caption className="sr-only">Liste du matériel</caption>
              <thead>
                <tr>
                  <th scope="col" className={`${thClass} hidden w-16 md:table-cell`}>
                    <span className="sr-only">Photo</span>
                  </th>
                  <th scope="col" className={thClass}>
                    Référence
                  </th>
                  <th scope="col" className={thClass}>
                    Désignation
                  </th>
                  <th scope="col" className={thClass}>
                    Catégorie
                  </th>
                  <th scope="col" className={thClass}>
                    Emplacement
                  </th>
                  <th scope="col" className={thClass}>
                    Affectation
                  </th>
                  <th scope="col" className={thClass}>
                    Statut
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className={`${rowClass} hover:bg-surface`}>
                    <td className={`${tdClass} hidden md:table-cell`}>
                      <Image
                        src={item.imageUrl ?? "/materiel/generic.svg"}
                        alt=""
                        width={56}
                        height={32}
                        unoptimized
                        className="h-8 w-14 rounded border border-line object-cover"
                      />
                    </td>
                    <td className={`${tdClass} whitespace-nowrap font-mono`}>
                      <Link href={`/materiel/${item.id}`} className="underline decoration-line underline-offset-2 hover:decoration-orange">
                        {item.reference}
                      </Link>
                    </td>
                    <td className={tdClass}>
                      <Link href={`/materiel/${item.id}`} className="hover:text-orange">
                        {item.designation}
                      </Link>
                    </td>
                    <td className={`${tdClass} text-grey`}>{item.category.name}</td>
                    <td className={`${tdClass} text-grey`}>{item.location?.name ?? "—"}</td>
                    <td className={`${tdClass} text-grey`}>
                      {item.currentUser?.fullName ?? item.assignedTeam?.name ?? "—"}
                    </td>
                    <td className={tdClass}>
                      <Badge tone={statusTone(item.status)}>{STATUS_LABEL[item.status]}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-3 py-2 text-xs text-grey">
            <p>
              {total} matériel{total > 1 ? "s" : ""}
            </p>
            {totalPages > 1 ? (
              <nav aria-label="Pagination" className="flex items-center gap-2">
                {query.page > 1 ? (
                  <Link href={hrefForPage(query.page - 1)} className={buttonClass("secondary")}>
                    Précédent
                  </Link>
                ) : null}
                <span>
                  Page {query.page} sur {totalPages}
                </span>
                {query.page < totalPages ? (
                  <Link href={hrefForPage(query.page + 1)} className={buttonClass("secondary")}>
                    Suivant
                  </Link>
                ) : null}
              </nav>
            ) : null}
          </div>
        </Card>
      )}
    </>
  );
}
