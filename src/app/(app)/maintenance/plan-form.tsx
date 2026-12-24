"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { controlClass, Field } from "@/components/field";
import { useMessages } from "@/lib/i18n/client";
import { createMaintenancePlanSchema } from "@/lib/validation/maintenance-plan";

type EquipmentOption = { id: string; reference: string; designation: string };
type FieldName = "equipmentId" | "intervalMonths" | "lastDoneAt";
type FieldErrors = Partial<Record<FieldName, string>>;

/** LIT-23 : planifier une maintenance préventive périodique pour un matériel. */
export function PlanForm({ equipment }: { equipment: EquipmentOption[] }) {
  const router = useRouter();
  const { preventivePlans: copy } = useMessages();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const equipmentId = String(data.get("equipmentId") ?? "");
    const intervalRaw = String(data.get("intervalMonths") ?? "").trim();
    const parsed = createMaintenancePlanSchema.safeParse({
      equipmentId,
      intervalMonths: intervalRaw === "" ? Number.NaN : Number(intervalRaw),
      lastDoneAt: String(data.get("lastDoneAt") ?? ""),
    });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]) as FieldName;
        if (field && !next[field]) next[field] = issue.message;
      }
      setErrors(next);
      setFormError(
        next.equipmentId ?? next.intervalMonths ?? next.lastDoneAt ?? copy.intervalInvalid,
      );
      return;
    }

    setPending(true);
    setErrors({});
    setFormError(null);
    setCreated(null);
    try {
      const response = await fetch("/api/maintenance-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (response.status === 201) {
        const reference =
          equipment.find((item) => item.id === parsed.data.equipmentId)?.reference ?? "";
        form.reset();
        setOpen(false);
        setCreated(reference);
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
    return null;
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div>
      {created ? (
        <p
          role="status"
          className="mb-4 rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
        >
          {copy.created(created)}
        </p>
      ) : null}

      {!open ? (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setCreated(null);
          }}
          className="inline-flex h-11 items-center rounded-md bg-orange px-4 text-base font-medium text-navy transition-opacity hover:opacity-90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
        >
          {copy.create}
        </button>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {formError ? (
            <p
              role="alert"
              className="rounded-md border-l-4 border-orange bg-orange/10 p-3 text-sm text-navy"
            >
              {formError}
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              name="equipmentId"
              label={copy.equipment}
              required
              error={errors.equipmentId}
              className="sm:col-span-2"
            >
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
            <Field
              name="intervalMonths"
              label={copy.interval}
              hint={copy.intervalHint}
              required
              error={errors.intervalMonths}
            >
              {(aria) => (
                <input
                  {...aria}
                  type="number"
                  min={1}
                  max={60}
                  step={1}
                  inputMode="numeric"
                  defaultValue={6}
                  className={controlClass}
                />
              )}
            </Field>
            <Field
              name="lastDoneAt"
              label={copy.lastDoneAt}
              hint={copy.lastDoneAtHint}
              error={errors.lastDoneAt}
            >
              {(aria) => <input {...aria} type="date" max={today} className={controlClass} />}
            </Field>
          </div>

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
              {pending ? copy.creating : copy.createSubmit}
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
