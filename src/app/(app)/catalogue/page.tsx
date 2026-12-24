import Form from "next/form";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import type { EquipmentStatus } from "@prisma/client";
import { auth } from "@/auth";
import { ExportActions } from "@/components/export-actions";
import { controlClass, Field } from "@/components/field";
import { getI18n } from "@/lib/i18n/server";
import { parsePagination } from "@/lib/pagination";
import { can } from "@/lib/rbac";
import { getEquipmentFormOptions, listCatalogue } from "@/lib/services/equipment";
import { CATALOGUE_STATUSES, equipmentFiltersSchema } from "@/lib/validation/equipment";

// Statuts qui demandent l'attention : badge orange (texte navy, 4,7:1). Le libellé porte le sens.
const ATTENTION: readonly EquipmentStatus[] = ["LOANED", "MAINTENANCE", "BROKEN"];

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CataloguePage(props: PageProps<"/catalogue">) {
  const session = await auth();
  const { messages } = await getI18n();
  const { catalogue, equipmentFields, equipmentStatusLabels } = messages;
  const searchParams = await props.searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    const single = first(value);
    if (single) params.set(key, single);
  }
  const pagination = parsePagination(params);
  const createdId = params.get("nouveau");

  // Une adresse bricolée ne doit pas casser la page : on retombe sur le catalogue complet.
  const parsed = equipmentFiltersSchema.safeParse(Object.fromEntries(params));
  const filters = parsed.success ? parsed.data : {};
  const filtered = Object.values(filters).some(Boolean);

  const [{ items, total }, options] = await Promise.all([
    listCatalogue(pagination, filters),
    getEquipmentFormOptions(),
  ]);
  const pages = Math.max(1, Math.ceil(total / pagination.pageSize));
  const canWrite = can(session?.user.role, "equipment:write");
  const canExport = can(session?.user.role, "export:read");
  const created = createdId ? items.find((item) => item.id === createdId) : undefined;
  const exportQuery = {
    search: filters.search,
    categoryId: filters.categoryId,
    locationId: filters.locationId,
    status: filters.status,
    available: filters.available ? "true" : undefined,
  };

  // La pagination garde la recherche et les filtres.
  const pageHref = (page: number) => {
    const next = new URLSearchParams(params);
    next.delete("nouveau");
    next.set("page", String(page));
    return `/catalogue?${next}`;
  };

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
        {canWrite || canExport ? (
          <div className="flex flex-wrap items-center gap-2">
            {canExport ? <ExportActions baseHref="/api/equipment/export" query={exportQuery} /> : null}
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

      {/* GET sans JavaScript requis : l'adresse garde les critères et se partage. La clé
          remonte le formulaire à chaque navigation, sinon « Réinitialiser » laisserait les anciennes saisies. */}
      <Form
        key={params.toString()}
        action="/catalogue"
        role="search"
        aria-label={catalogue.filters}
        className="mt-6 rounded-xl border border-line bg-white p-4"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field name="search" label={catalogue.search} className="sm:col-span-2 lg:col-span-4">
            {(aria) => (
              <input
                {...aria}
                type="search"
                maxLength={100}
                defaultValue={filters.search ?? ""}
                placeholder={catalogue.searchPlaceholder}
                className={controlClass}
              />
            )}
          </Field>
          <Field name="categoryId" label={equipmentFields.categoryId}>
            {(aria) => (
              <select {...aria} defaultValue={filters.categoryId ?? ""} className={controlClass}>
                <option value="">{catalogue.allCategories}</option>
                {options.categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field name="locationId" label={equipmentFields.locationId}>
            {(aria) => (
              <select {...aria} defaultValue={filters.locationId ?? ""} className={controlClass}>
                <option value="">{catalogue.allLocations}</option>
                {options.locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field name="status" label={equipmentFields.status}>
            {(aria) => (
              <select {...aria} defaultValue={filters.status ?? ""} className={controlClass}>
                <option value="">{catalogue.allStatuses}</option>
                {CATALOGUE_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {equipmentStatusLabels[status]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <label className="flex h-11 items-center gap-2 self-end text-base text-navy">
            <input
              type="checkbox"
              name="available"
              value="true"
              defaultChecked={filters.available === true}
              className="size-5 accent-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
            />
            {catalogue.availableOnly}
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-navy px-4 text-base font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
          >
            <Search size={18} aria-hidden />
            {catalogue.apply}
          </button>
          {filtered ? (
            <Link
              href="/catalogue"
              className="inline-flex min-h-11 items-center rounded-sm text-base font-medium text-navy underline underline-offset-4 hover:text-grey focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
            >
              {catalogue.reset}
            </Link>
          ) : null}
        </div>
      </Form>

      {!parsed.success ? (
        <p role="status" className="mt-4 rounded-md border-l-4 border-orange bg-white p-4 text-navy">
          {catalogue.invalidFilters}
        </p>
      ) : null}

      {items.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-grey bg-white p-8 text-center">
          {filtered ? (
            <>
              <p className="font-semibold text-navy">{catalogue.noMatchTitle}</p>
              <p className="mt-1 text-grey">{catalogue.noMatchText}</p>
            </>
          ) : (
            <>
              <p className="font-semibold text-navy">{catalogue.emptyTitle}</p>
              <p className="mt-1 text-grey">{canWrite ? catalogue.emptyAdmin : catalogue.emptyOther}</p>
            </>
          )}
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-line bg-white">
          <table className="table-stack w-full text-left text-sm">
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
                  className={`border-b border-line last:border-b-0 max-sm:px-4 ${item.id === created?.id ? "bg-surface" : ""}`}
                >
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-navy">
                    <Link
                      href={`/materiel/${item.id}`}
                      className="-my-3 inline-flex min-h-11 items-center rounded-sm text-navy underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
                    >
                      {item.reference}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-navy max-sm:flex-1">{item.designation}</td>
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
                    {item.currentUser?.fullName ??
                      (item.assignedTeam
                        ? catalogue.teamHolder(item.assignedTeam.name)
                        : catalogue.none)}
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
                href={pageHref(pagination.page - 1)}
                className="inline-flex h-11 items-center rounded-md border border-line bg-white px-4 font-medium text-navy hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
              >
                {catalogue.previous}
              </Link>
            ) : null}
            {pagination.page < pages ? (
              <Link
                href={pageHref(pagination.page + 1)}
                className="inline-flex h-11 items-center rounded-md border border-line bg-white px-4 font-medium text-navy hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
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
