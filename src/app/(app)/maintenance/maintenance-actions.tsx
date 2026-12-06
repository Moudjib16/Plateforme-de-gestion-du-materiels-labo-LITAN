"use client";

import { toast } from "sonner";
import { Select } from "@/components/ui/select";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Card, buttonClass, inputClass, labelClass } from "@/components/ui/primitives";

type EquipmentOption = { id: string; reference: string; designation: string };
type OpenInterventionOption = { id: string; label: string };
type FieldErrors = Record<string, string>;
type PostError = { message: string; fields: FieldErrors };

type ApiErrorBody = {
  error?: { message?: string; details?: { field: string; message: string }[] };
};

async function postJson(path: string, body: unknown): Promise<PostError | null> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.ok) return null;

  const data = (await response.json().catch(() => null)) as ApiErrorBody | null;
  return {
    message: data?.error?.message ?? "Erreur inattendue. Réessayez.",
    fields: Object.fromEntries(
      (data?.error?.details ?? []).map((detail) => [detail.field, detail.message]),
    ),
  };
}

/** Soumission JSON commune : fetch, erreurs françaises, rafraîchissement serveur. */
function useFormPost(submit: (data: FormData) => Promise<PostError | null>, onDone?: () => void) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string>();
  const [fields, setFields] = useState<FieldErrors>({});
  const [success, setSuccess] = useState(false);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setMessage(undefined);
    setFields({});
    setSuccess(false);

    startTransition(async () => {
      const error = await submit(data);
      if (error) {
        setMessage(error.message);
        setFields(error.fields);
        return;
      }
      form.reset();
      setSuccess(true);
      toast.success("C'est enregistré.");
      onDone?.();
      router.refresh();
    });
  }

  return { pending, message, fields, success, onSubmit };
}

function FormAlert({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-3 text-sm text-navy">
      {message}
    </p>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 text-sm font-medium text-navy">
      {message}
    </p>
  );
}

const textareaClass =
  "w-full rounded-md border border-grey bg-white px-3 py-2 text-base text-navy placeholder:text-grey focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 focus-visible:ring-offset-white aria-[invalid=true]:border-orange";

function SectionCard({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="p-5">
      <h2 className="text-lg font-semibold text-navy">{title}</h2>
      <p className="mt-1 text-sm text-grey">{hint}</p>
      <div className="mt-4">{children}</div>
    </Card>
  );
}

export function ReportFailureForm({ equipment, onDone }: { equipment: EquipmentOption[]; onDone?: () => void }) {
  const { pending, message, fields, success, onSubmit } = useFormPost(
    (data) =>
      postJson("/api/interventions", {
        equipmentId: data.get("equipmentId"),
        description: data.get("description"),
        photoUrl: data.get("photoUrl") || undefined,
      }),
    onDone,
  );

  if (equipment.length === 0) {
    return <p className="text-sm text-grey">Aucun matériel actif à signaler.</p>;
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormAlert message={message} />
      {success ? (
        <p role="status" className="text-sm text-navy">
          Panne signalée, intervention ouverte.
        </p>
      ) : null}

      <div>
        <label htmlFor="report-equipment" className={labelClass}>
          Matériel
        </label>
        <div className="mt-1">
          <Select
            id="report-equipment"
            name="equipmentId"
            options={equipment.map((item) => ({
              value: item.id,
              label: `${item.reference} · ${item.designation}`,
            }))}
            placeholder="Sélectionnez un matériel"
            invalid={Boolean(fields.equipmentId)}
            describedBy={fields.equipmentId ? "report-equipment-error" : undefined}
          />
        </div>
        <FieldError id="report-equipment-error" message={fields.equipmentId} />
      </div>

      <div>
        <label htmlFor="report-description" className={labelClass}>
          Description de la panne
        </label>
        <textarea
          id="report-description"
          name="description"
          rows={3}
          minLength={3}
          required
          aria-invalid={fields.description ? true : undefined}
          aria-describedby={fields.description ? "report-description-error" : undefined}
          className={`${textareaClass} mt-1`}
        />
        <FieldError id="report-description-error" message={fields.description} />
      </div>

      <div>
        <label htmlFor="report-photo" className={labelClass}>
          Photo (URL, facultatif)
        </label>
        <input
          id="report-photo"
          name="photoUrl"
          type="url"
          aria-invalid={fields.photoUrl ? true : undefined}
          aria-describedby={fields.photoUrl ? "report-photo-error" : undefined}
          className={`${inputClass} mt-1`}
        />
        <FieldError id="report-photo-error" message={fields.photoUrl} />
      </div>

      <button type="submit" disabled={pending} className={buttonClass("primary")}>
        {pending ? "Signalement…" : "Signaler la panne"}
      </button>
    </form>
  );
}

export function CloseInterventionForm({ interventions, onDone }: { interventions: OpenInterventionOption[]; onDone?: () => void }) {
  const { pending, message, fields, success, onSubmit } = useFormPost((data) => {
    const rawCost = String(data.get("cost") ?? "").trim();
    return postJson(`/api/interventions/${data.get("interventionId")}/close`, {
      result: data.get("result"),
      technician: data.get("technician") || undefined,
      cost: rawCost === "" ? undefined : Number(rawCost),
      restores: data.get("restores") === "on",
    });
  }, onDone);

  if (interventions.length === 0) {
    return <p className="text-sm text-grey">Aucune intervention ouverte à clôturer.</p>;
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormAlert message={message} />
      {success ? (
        <p role="status" className="text-sm text-navy">
          Intervention clôturée.
        </p>
      ) : null}

      <div>
        <label htmlFor="close-intervention" className={labelClass}>
          Intervention
        </label>
        <div className="mt-1">
          <Select
            id="close-intervention"
            name="interventionId"
            options={interventions.map((item) => ({ value: item.id, label: item.label }))}
            placeholder="Sélectionnez une intervention"
          />
        </div>
      </div>

      <div>
        <label htmlFor="close-result" className={labelClass}>
          Résultat
        </label>
        <textarea
          id="close-result"
          name="result"
          rows={3}
          minLength={3}
          required
          aria-invalid={fields.result ? true : undefined}
          aria-describedby={fields.result ? "close-result-error" : undefined}
          className={`${textareaClass} mt-1`}
        />
        <FieldError id="close-result-error" message={fields.result} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="close-technician" className={labelClass}>
            Intervenant (facultatif)
          </label>
          <input
            id="close-technician"
            name="technician"
            aria-invalid={fields.technician ? true : undefined}
            aria-describedby={fields.technician ? "close-technician-error" : undefined}
            className={`${inputClass} mt-1`}
          />
          <FieldError id="close-technician-error" message={fields.technician} />
        </div>
        <div>
          <label htmlFor="close-cost" className={labelClass}>
            Coût (facultatif)
          </label>
          <input
            id="close-cost"
            name="cost"
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            aria-invalid={fields.cost ? true : undefined}
            aria-describedby={fields.cost ? "close-cost-error" : undefined}
            className={`${inputClass} mt-1`}
          />
          <FieldError id="close-cost-error" message={fields.cost} />
        </div>
      </div>

      <div className="flex items-start gap-2">
        <input
          id="close-restores"
          name="restores"
          type="checkbox"
          className="mt-1 h-4 w-4 rounded border-grey text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
        />
        <label htmlFor="close-restores" className="text-sm text-navy">
          Remise en service du matériel
          <span className="mt-0.5 block text-xs text-grey">
            Cochez si le matériel réparé redevient disponible.
          </span>
        </label>
      </div>

      <button type="submit" disabled={pending} className={buttonClass("secondary")}>
        {pending ? "Clôture…" : "Clôturer l'intervention"}
      </button>
    </form>
  );
}

export function CreatePlanForm({ equipment, onDone }: { equipment: EquipmentOption[]; onDone?: () => void }) {
  const { pending, message, fields, success, onSubmit } = useFormPost((data) =>
    postJson("/api/maintenance-plans", {
      equipmentId: data.get("equipmentId"),
      intervalMonths: Number(data.get("intervalMonths")),
    }),
    onDone,
  );

  if (equipment.length === 0) {
    return <p className="text-sm text-grey">Aucun matériel actif à planifier.</p>;
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormAlert message={message} />
      {success ? (
        <p role="status" className="text-sm text-navy">
          Plan de maintenance créé.
        </p>
      ) : null}

      <div>
        <label htmlFor="plan-equipment" className={labelClass}>
          Matériel
        </label>
        <div className="mt-1">
          <Select
            id="plan-equipment"
            name="equipmentId"
            options={equipment.map((item) => ({
              value: item.id,
              label: `${item.reference} · ${item.designation}`,
            }))}
            placeholder="Sélectionnez un matériel"
            invalid={Boolean(fields.equipmentId)}
            describedBy={fields.equipmentId ? "plan-equipment-error" : undefined}
          />
        </div>
        <FieldError id="plan-equipment-error" message={fields.equipmentId} />
      </div>

      <div>
        <label htmlFor="plan-interval" className={labelClass}>
          Intervalle (mois)
        </label>
        <input
          id="plan-interval"
          name="intervalMonths"
          type="number"
          min={1}
          max={60}
          step={1}
          required
          aria-invalid={fields.intervalMonths ? true : undefined}
          aria-describedby={fields.intervalMonths ? "plan-interval-error" : undefined}
          className={`${inputClass} mt-1`}
        />
        <FieldError id="plan-interval-error" message={fields.intervalMonths} />
      </div>

      <button type="submit" disabled={pending} className={buttonClass("secondary")}>
        {pending ? "Création…" : "Créer le plan"}
      </button>
    </form>
  );
}

export function MaintenanceActions({
  equipment,
  openInterventions,
  canManage,
}: {
  equipment: EquipmentOption[];
  openInterventions: OpenInterventionOption[];
  canManage: boolean;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <SectionCard
        title="Signaler une panne"
        hint="Le matériel passe « en panne » et une intervention corrective est ouverte."
      >
        <ReportFailureForm equipment={equipment} />
      </SectionCard>

      {canManage ? (
        <>
          <SectionCard
            title="Clôturer une intervention"
            hint="Un résultat concluant sur une panne remet le matériel à disposition."
          >
            <CloseInterventionForm interventions={openInterventions} />
          </SectionCard>
          <SectionCard
            title="Planifier un entretien préventif"
            hint="La prochaine échéance est calculée à partir de la date du jour."
          >
            <CreatePlanForm equipment={equipment} />
          </SectionCard>
        </>
      ) : null}
    </div>
  );
}
