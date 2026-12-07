import Link from "next/link";
import { Plus } from "lucide-react";
import type { EquipmentStatus } from "@prisma/client";
import { auth } from "@/auth";
import { catalogue, equipmentFields, equipmentStatusLabels } from "@/lib/i18n/fr";
import { parsePagination } from "@/lib/pagination";
import { can } from "@/lib/rbac";
import { listCatalogue } from "@/lib/services/equipment";

// Statuts qui demandent l'attention : badge orange (texte navy, 4,7:1). Le libellé porte le sens.
const ATTENTION: readonly EquipmentStatus[] = ["LOANED", "MAINTENANCE", "BROKEN"];

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CataloguePage(props: PageProps<"/catalogue">) {
  const session = await auth();
  const searchParams = await props.searchParams;
  const pagination = parsePagination(new URLSearchParams({ page: first(searchParams.page) ?? "" }));
  const createdId = first(searchParams.nouveau);

  const { items, total } = await listCatalogue(pagination);
  const pages = Math.max(1, Math.ceil(total / pagination.pageSize));
  const canWrite = can(session?.user.role, "equipment:write");
  const created = createdId ? items.find((item) => item.id === createdId) : undefined;

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
            {catalogue.eyebrow}
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-navy">{catalogue.title}</h1>
          <p className="mt-1 text-grey">{catalogue.count(total)}</p>
        </div>
        {canWrite ? (
          <Link
            href="/materiel/nouveau"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-orange px-4 text-base font-medium text-navy transition-opacity hover:opacity-90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
          >
            <Plus size={18} aria-hidden />
            {catalogue.add}
          </Link>
        ) : null}
      </div>

      {created ? (
        <p
          role="status"
          className="mt-6 rounded-md border-l-4 border-orange bg-white p-4 text-base text-navy"
        >
          {catalogue.created(created.reference)}
        </p>
      ) : null}

      {items.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-grey bg-white p-8 text-center">
          <p className="font-semibold text-navy">{catalogue.emptyTitle}</p>
          <p className="mt-1 text-grey">{canWrite ? catalogue.emptyAdmin : catalogue.emptyOther}</p>
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-grey">
                <th scope="col" className="px-4 py-3 font-medium">
                  {equipmentFields.reference}
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  {equipmentFields.designation}
                </th>
                <th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">
                  {equipmentFields.categoryId}
                </th>
                <th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">
                  {equipmentFields.locationId}
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  {equipmentFields.status}
                </th>
                <th scope="col" className="hidden px-4 py-3 font-medium lg:table-cell">
                  {equipmentFields.currentUserId}
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr
                  key={item.id}
                  className={`border-b border-line last:border-b-0 ${item.id === created?.id ? "bg-surface" : ""}`}
                >
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-navy">
                    <Link
                      href={`/materiel/${item.id}`}
                      className="rounded-sm text-navy underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
                    >
                      {item.reference}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-navy">{item.designation}</td>
                  <td className="hidden px-4 py-3 text-navy md:table-cell">{item.category.name}</td>
                  <td className="hidden px-4 py-3 text-navy md:table-cell">
                    {item.location?.name ?? catalogue.none}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
                        ATTENTION.includes(item.status)
                          ? "bg-orange text-navy"
                          : "border border-line bg-surface text-grey"
                      }`}
                    >
                      {equipmentStatusLabels[item.status]}
                    </span>
                  </td>
                  <td className="hidden px-4 py-3 text-navy lg:table-cell">
                    {item.currentUser?.fullName ?? catalogue.none}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 ? (
        <nav aria-label={catalogue.pagination} className="mt-4 flex items-center justify-between text-sm">
          <span className="text-grey">{catalogue.page(pagination.page, pages)}</span>
          <div className="flex gap-2">
            {pagination.page > 1 ? (
              <Link
                href={`/catalogue?page=${pagination.page - 1}`}
                className="rounded-md border border-line bg-white px-3 py-1.5 font-medium text-navy hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
              >
                {catalogue.previous}
              </Link>
            ) : null}
            {pagination.page < pages ? (
              <Link
                href={`/catalogue?page=${pagination.page + 1}`}
                className="rounded-md border border-line bg-white px-3 py-1.5 font-medium text-navy hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
              >
                {catalogue.next}
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}
    </>
  );
}
