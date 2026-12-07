import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { auth } from "@/auth";
import { equipmentDetail, equipmentFields, equipmentStatusLabels } from "@/lib/i18n/fr";
import { can } from "@/lib/rbac";
import { getEquipment } from "@/lib/services/equipment";
import { ApiError } from "@/lib/errors";
import { DetailActions } from "./detail-actions";

/** LIT-05 : la fiche reste accessible une fois le matériel archivé, sinon l'historique serait perdu. */
export default async function EquipmentPage(props: PageProps<"/materiel/[id]">) {
  const session = await auth();
  const { id } = await props.params;

  const equipment = await getEquipment(id).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });

  const canWrite = can(session?.user.role, "equipment:write");
  const date = new Intl.DateTimeFormat("fr-FR").format;

  const rows: { label: string; value: string }[] = [
    { label: equipmentFields.reference, value: equipment.reference },
    { label: equipmentFields.categoryId, value: equipment.category.name },
    { label: equipmentFields.supplierId, value: equipment.supplier?.name ?? equipmentDetail.none },
    { label: equipmentFields.locationId, value: equipment.location?.name ?? equipmentDetail.none },
    { label: equipmentFields.status, value: equipmentStatusLabels[equipment.status] },
    {
      label: equipmentFields.currentUserId,
      value: equipment.currentUser?.fullName ?? equipmentDetail.none,
    },
    {
      label: equipmentFields.acquisitionDate,
      value: equipment.acquisitionDate
        ? date(new Date(equipment.acquisitionDate))
        : equipmentDetail.none,
    },
  ];

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href="/catalogue"
        className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-navy transition-colors hover:text-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
      >
        <ArrowLeft size={16} aria-hidden />
        {equipmentDetail.back}
      </Link>

      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
            {equipmentDetail.eyebrow}
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-navy">{equipment.designation}</h1>
          <p className="mt-1 font-mono text-sm text-grey">{equipment.reference}</p>
        </div>
        {canWrite ? (
          <DetailActions
            id={equipment.id}
            reference={equipment.reference}
            archived={equipment.isArchived}
          />
        ) : null}
      </div>

      {equipment.isArchived ? (
        <p role="status" className="mt-6 rounded-md border-l-4 border-orange bg-orange/10 p-4 text-navy">
          {equipmentDetail.archivedNotice}
        </p>
      ) : null}

      <section className="mt-6 rounded-xl border border-line bg-white p-5">
        <h2 className="text-lg font-semibold text-navy">{equipmentDetail.detailTitle}</h2>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          {rows.map((row) => (
            <div key={row.label}>
              <dt className="text-sm text-grey">{row.label}</dt>
              <dd className="text-navy">{row.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-sm text-grey">{equipmentFields.notes}</p>
          <p className="mt-1 text-navy">{equipment.notes ?? equipmentDetail.noNote}</p>
        </div>
      </section>
    </div>
  );
}
