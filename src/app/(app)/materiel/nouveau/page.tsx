import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { Card, PageHeader } from "@/components/ui/primitives";
import { prisma } from "@/lib/prisma";
import { can } from "@/lib/rbac";
import { EquipmentForm } from "../equipment-form";

export const dynamic = "force-dynamic";

export default async function NouveauMaterielPage() {
  const session = await auth();
  if (!session) redirect("/login");
  if (!can(session.user.role, "equipment:write")) notFound();

  const [categories, locations, suppliers] = await Promise.all([
    prisma.category.findMany({ where: { isArchived: false }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.location.findMany({ where: { isArchived: false }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.supplier.findMany({ where: { isArchived: false }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  return (
    <>
      <PageHeader
        title="Nouveau matériel"
        subtitle="Ajoutez un équipement au catalogue du laboratoire."
      />
      <Card className="max-w-3xl p-5">
        <EquipmentForm
          mode="create"
          categories={categories}
          locations={locations}
          suppliers={suppliers}
        />
      </Card>
    </>
  );
}
