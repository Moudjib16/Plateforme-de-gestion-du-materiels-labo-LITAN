"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { controlClass, Field } from "@/components/field";
import { useMessages } from "@/lib/i18n/client";
import { closeInterventionSchema } from "@/lib/validation/maintenance-admin";

type FieldName = "result" | "technician" | "cost";
type FieldErrors = Partial<Record<FieldName, string>>;

/** LIT-17 : clôturer une intervention ouverte depuis la liste. */
export function CloseInterventionButton({
  interventionId,
  reference,
}: {
  interventionId: string;
  reference: string;
}) {
  const router = useRouter();
  const { maintenanceAdmin: copy } = useMessages();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);

    const parsed = closeInterventionSchema.safeParse({
      result: String(data.get("result") ?? ""),
      technician: String(data.get("technician") ?? ""),
      cost: String(data.get("cost") ?? ""),
    });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]);
        if ((field === "result" || field === "technician" || field === "cost") && !next[field]) {
          next[field] = issue.message;
        }
      }
      setErrors(next);
      setFormError(next.result ?? next.cost ?? next.technician ?? copy.resultRequired);
      return;
    }

    setPending(true);
    setErrors({});
    setFormError(null);
    try {
      const response = await fetch(`/api/interventions/${interventionId}/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (response.ok) {
        form.reset();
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

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-11 items-center justify-center rounded-md bg-orange px-3 text-sm font-medium text-navy transition-opacity hover:opacity-90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
      >
        {copy.close}
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="w-full max-w-sm space-y-3">
      <p className="text-sm font-medium text-navy">{copy.closeTitle(reference)}</p>
      {formError ? (
        <p role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-3 text-sm text-navy">
          {formError}
        </p>
      ) : null}

      <Field name="result" label={copy.result} hint={copy.resultHint} required error={errors.result}>
        {(aria) => <textarea {...aria} rows={2} className={controlClass} />}
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="technician" label={copy.technician} error={errors.technician}>
          {(aria) => <input {...aria} className={controlClass} />}
        </Field>
        <Field name="cost" label={copy.cost} error={errors.cost}>
          {(aria) => <input {...aria} inputMode="decimal" className={controlClass} />}
        </Field>
      </div>
      <p className="text-xs text-grey">{copy.restoreNote}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className="inline-flex h-11 items-center gap-2 rounded-md bg-orange px-4 text-sm font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
        >
          {pending ? (
            <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
          ) : null}
          {copy.closeSubmit}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setErrors({});
            setFormError(null);
          }}
          disabled={pending}
          className="inline-flex h-11 items-center rounded-md border border-line bg-white px-4 text-sm font-medium text-navy transition-colors hover:border-orange disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
        >
          {copy.cancel}
        </button>
      </div>
    </form>
  );
}
