"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { controlClass, Field } from "@/components/field";
import { useMessages } from "@/lib/i18n/client";
import { recordInterventionSchema } from "@/lib/validation/maintenance-admin";

type EquipmentOption = { id: string; reference: string; designation: string };

type FieldName =
  | "equipmentId"
  | "type"
  | "date"
  | "technician"
  | "cost"
  | "result"
  | "description";
type FieldErrors = Partial<Record<FieldName, string>>;

/** LIT-17 : enregistrer une réparation ou une maintenance préventive déjà réalisée. */
export function RecordInterventionForm({ equipment }: { equipment: EquipmentOption[] }) {
  const router = useRouter();
  const { maintenanceAdmin: copy } = useMessages();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [recorded, setRecorded] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);

    const parsed = recordInterventionSchema.safeParse({
      equipmentId: String(data.get("equipmentId") ?? ""),
      type: String(data.get("type") ?? ""),
      date: String(data.get("date") ?? ""),
      technician: String(data.get("technician") ?? ""),
      cost: String(data.get("cost") ?? ""),
      result: String(data.get("result") ?? ""),
      description: String(data.get("description") ?? ""),
    });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]) as FieldName;
        if (field && !next[field]) next[field] = issue.message;
      }
      setErrors(next);
      setFormError(
        next.equipmentId ??
          next.type ??
          next.date ??
          next.technician ??
          next.cost ??
          next.result ??
          next.description ??
          copy.resultRequired,
      );
      return;
    }

    setPending(true);
    setErrors({});
    setFormError(null);
    setRecorded(false);
    try {
      const response = await fetch("/api/interventions/records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (response.status === 201) {
        form.reset();
        setRecorded(true);
        setOpen(false);
        router.refresh();
        return;
      }

      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setFormError(
        response.status === 401 ? copy.sessionExpired : (payload?.error?.message ?? copy.unknown),
      );
    } catch {
      setFormError(copy.network);
    } finally {
      setPending(false);
    }
  }

  if (equipment.length === 0) {
    return <p className="text-sm text-grey">{copy.closedEmpty}</p>;
  }

  return (
    <div>
      {recorded ? (
        <p
          role="status"
          className="mb-4 rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
        >
          {copy.recorded}
        </p>
      ) : null}

      {!open ? (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setRecorded(false);
          }}
          className="inline-flex h-11 items-center rounded-md bg-orange px-4 text-base font-medium text-navy transition-opacity hover:opacity-90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
        >
          {copy.record}
        </button>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {formError ? (
            <p role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-3 text-sm text-navy">
              {formError}
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="equipmentId" label={copy.equipment} required error={errors.equipmentId}>
              {(aria) => (
                <select {...aria} className={controlClass} defaultValue="">
                  <option value="" disabled>
                    {copy.equipmentPlaceholder}
                  </option>
                  {equipment.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.reference} - {item.designation}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field name="type" label={copy.type} required error={errors.type}>
              {(aria) => (
                <select {...aria} className={controlClass} defaultValue="CORRECTIVE">
                  <option value="CORRECTIVE">{copy.corrective}</option>
                  <option value="PREVENTIVE">{copy.preventive}</option>
                </select>
              )}
            </Field>
            <Field name="date" label={copy.date} required error={errors.date}>
              {(aria) => <input {...aria} type="date" className={controlClass} />}
            </Field>
            <Field name="technician" label={copy.technician} error={errors.technician}>
              {(aria) => <input {...aria} className={controlClass} />}
            </Field>
            <Field name="cost" label={copy.cost} error={errors.cost}>
              {(aria) => <input {...aria} inputMode="decimal" className={controlClass} />}
            </Field>
          </div>

          <Field name="result" label={copy.result} hint={copy.resultHint} required error={errors.result}>
            {(aria) => <textarea {...aria} rows={2} className={controlClass} />}
          </Field>
          <Field name="description" label={copy.description} error={errors.description}>
            {(aria) => <textarea {...aria} rows={2} className={controlClass} />}
          </Field>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={pending}
              aria-busy={pending}
              className="inline-flex h-11 items-center gap-2 rounded-md bg-orange px-5 text-base font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
            >
              {pending ? (
                <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
              ) : null}
              {copy.recordSubmit}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setErrors({});
                setFormError(null);
              }}
              disabled={pending}
              className="inline-flex h-11 items-center rounded-md border border-line bg-white px-5 text-base font-medium text-navy transition-colors hover:border-orange disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
            >
              {copy.cancel}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
