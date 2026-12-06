import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { auth } from "@/auth";
import { Badge, Card } from "@/components/ui/primitives";
import { prisma } from "@/lib/prisma";
import { can } from "@/lib/rbac";
import type { EquipmentStatusValue } from "@/lib/validation/equipment";
import { EquipmentActions } from "../equipment-actions";
import { EquipmentForm } from "../equipment-form";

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

const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" });

type Props = { params: Promise<{ id: string }> };

export default async function MaterielDetailPage({ params }: Props) {
  const session = await auth();
  if (!session) redirect("/login");

  const { id } = await params;
  const equipment = await prisma.equipment.findUnique({
    where: { id },
    include: {
      category: { select: { id: true, name: true } },
      supplier: { select: { id: true, name: true, contact: true } },
      location: { select: { id: true, name: true } },
      currentUser: { select: { id: true, fullName: true } },
      assignedTeam: { select: { id: true, name: true } },
    },
  });
  if (!equipment) notFound();

  const canWrite = can(session.user.role, "equipment:write");

  const [categories, locations, suppliers, users, teams] = canWrite
    ? await Promise.all([
        prisma.category.findMany({ where: { isArchived: false }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
        prisma.location.findMany({ where: { isArchived: false }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
        prisma.supplier.findMany({ where: { isArchived: false }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
        prisma.user.findMany({ where: { isActive: true }, orderBy: { fullName: "asc" }, select: { id: true, fullName: true } }),
        prisma.team.findMany({ where: { isArchived: false }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
      ])
    : [[], [], [], [], []];

  const holder = equipment.currentUser?.fullName ?? equipment.assignedTeam?.name ?? "Non affecté";

  return (
    <>
      <Link
        href="/materiel"
        className="inline-flex items-center gap-1 text-sm text-grey hover:text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
      >
        <ArrowLeft size={16} aria-hidden />
        Matériel
      </Link>

      <div className="mb-6 mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold text-navy">{equipment.designation}</h1>
        <Badge tone={statusTone(equipment.status)}>{STATUS_LABEL[equipment.status]}</Badge>
      </div>
      <p className="mb-6 font-mono text-sm text-grey">{equipment.reference}</p>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <Image
            src={equipment.imageUrl ?? "/materiel/generic.svg"}
            alt={`Illustration : ${equipment.designation}`}
            width={640}
            height={360}
            unoptimized
            priority
            className="w-full rounded-xl border border-line bg-surface object-cover"
          />
          <Card className="p-5">
            <h2 className="text-base font-semibold text-navy">Fiche matériel</h2>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-grey">Référence</dt>
                <dd className="mt-1 font-mono text-sm text-navy">{equipment.reference}</dd>
              </div>
              <div>
                <dt className="text-sm text-grey">Catégorie</dt>
                <dd className="mt-1 text-sm text-navy">{equipment.category.name}</dd>
              </div>
              <div>
                <dt className="text-sm text-grey">Fournisseur</dt>
                <dd className="mt-1 text-sm text-navy">
                  {equipment.supplier ? equipment.supplier.name : "—"}
                  {equipment.supplier?.contact ? (
                    <span className="block text-xs text-grey">{equipment.supplier.contact}</span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-grey">Emplacement</dt>
                <dd className="mt-1 text-sm text-navy">{equipment.location?.name ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-sm text-grey">Date d&apos;acquisition</dt>
                <dd className="mt-1 text-sm text-navy">
                  {equipment.acquisitionDate ? (
                    <time dateTime={equipment.acquisitionDate.toISOString()}>
                      {dateFormat.format(equipment.acquisitionDate)}
                    </time>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-grey">Affectation</dt>
                <dd className="mt-1 text-sm text-navy">{holder}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-sm text-grey">Notes</dt>
                <dd className="mt-1 whitespace-pre-line text-sm text-navy">{equipment.notes || "—"}</dd>
              </div>
            </dl>
          </Card>

          {canWrite ? (
            <Card className="p-5">
              <h2 className="mb-4 text-base font-semibold text-navy">Modifier</h2>
              <EquipmentForm
                mode="edit"
                categories={categories}
                locations={locations}
                suppliers={suppliers}
                equipment={{
                  id: equipment.id,
                  reference: equipment.reference,
                  designation: equipment.designation,
                  categoryId: equipment.categoryId,
                  supplierId: equipment.supplierId,
                  locationId: equipment.locationId,
                  acquisitionDate: equipment.acquisitionDate
                    ? equipment.acquisitionDate.toISOString().slice(0, 10)
                    : null,
                  notes: equipment.notes,
                }}
              />
            </Card>
          ) : null}
        </div>

        {canWrite ? (
          <Card className="p-5">
            <h2 className="mb-4 text-base font-semibold text-navy">Actions</h2>
            <EquipmentActions
              equipmentId={equipment.id}
              status={equipment.status}
              isArchived={equipment.isArchived}
              canWrite={canWrite}
              users={users.map((user) => ({ id: user.id, name: user.fullName }))}
              teams={teams}
            />
          </Card>
        ) : null}
      </div>
    </>
  );
}
