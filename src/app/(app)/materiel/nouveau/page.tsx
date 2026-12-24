import { auth } from "@/auth";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { getEquipmentFormOptions } from "@/lib/services/equipment";
import { EquipmentForm } from "../equipment-form";

export default async function NewEquipmentPage() {
  const session = await auth();
  const { messages } = await getI18n();
  const { app, equipmentForm } = messages;

  // Confort d'affichage : la seule vérité est le 403 de POST /api/equipment.
  if (!can(session?.user.role, "equipment:write")) {
    return (
      <div role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-navy">
        <p className="font-semibold">{app.accessDenied}</p>
        <p className="mt-1">{app.accessDeniedText}</p>
      </div>
    );
  }

  const options = await getEquipmentFormOptions();

  return (
    <div className="mx-auto max-w-3xl">
      <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
        {equipmentForm.eyebrow}
      </p>
      <h1 className="mt-1 text-3xl font-semibold text-navy">{equipmentForm.title}</h1>
      <p className="mt-1 text-grey">{equipmentForm.subtitle}</p>

      {options.categories.length === 0 ? (
        <p
          role="alert"
          className="mt-6 rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
        >
          {equipmentForm.noCategory}
        </p>
      ) : (
        <EquipmentForm options={options} cancelHref="/catalogue" />
      )}
    </div>
  );
}
