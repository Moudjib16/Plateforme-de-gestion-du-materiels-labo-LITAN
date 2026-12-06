"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { equipmentFields, equipmentForm, equipmentStatusLabels } from "@/lib/i18n/fr";
import type { EquipmentFormOptions } from "@/lib/services/equipment";
import { createEquipmentSchema, INITIAL_STATUSES } from "@/lib/validation/equipment";

type FieldName = keyof typeof equipmentFields;
type FieldErrors = Partial<Record<FieldName, string>>;

// Ordre du cahier des charges (§3.1) : sert aussi à placer le focus sur la première erreur.
const FIELD_ORDER = Object.keys(equipmentFields) as FieldName[];

// Recette « champ » de l'écran de connexion.
const control =
  "mt-1 h-11 w-full rounded-md border border-grey bg-white px-3 text-base text-navy placeholder:text-grey focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 focus-visible:ring-offset-white aria-[invalid=true]:border-orange";

function toFieldErrors(issues: readonly { field: string; message: string }[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of issues) {
    const field = issue.field as FieldName;
    if (FIELD_ORDER.includes(field) && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

type FieldProps = {
  name: FieldName;
  required?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  children: (aria: {
    id: string;
    name: FieldName;
    "aria-invalid"?: true;
    "aria-describedby"?: string;
    required?: boolean;
  }) => React.ReactNode;
};

function Field({ name, required, hint, error, className, children }: FieldProps) {
  const describedBy = [hint ? `${name}-hint` : null, error ? `${name}-error` : null]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={className}>
      <label htmlFor={name} className="block text-base font-medium text-navy">
        {equipmentFields[name]}
        {required ? <span aria-hidden> *</span> : null}
      </label>
      {children({
        id: name,
        name,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy || undefined,
        required: required || undefined,
      })}
      {hint ? (
        <p id={`${name}-hint`} className="mt-1 text-xs text-grey">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${name}-error`} className="mt-1 text-sm font-medium text-navy">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function EquipmentForm({ options }: { options: EquipmentFormOptions }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function showErrors(next: FieldErrors, message: string) {
    setErrors(next);
    setFormError(message);
    const firstInvalid = FIELD_ORDER.find((field) => next[field]);
    if (firstInvalid) formRef.current?.querySelector<HTMLElement>(`#${firstInvalid}`)?.focus();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const values = Object.fromEntries(new FormData(event.currentTarget));
    const parsed = createEquipmentSchema.safeParse(values);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => ({
        field: String(i.path[0]),
        message: i.message,
      }));
      showErrors(toFieldErrors(issues), equipmentForm.fixErrors);
      return;
    }

    setPending(true);
    setErrors({});
    setFormError(null);
    try {
      const response = await fetch("/api/equipment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      if (response.ok) {
        const created = (await response.json()) as { id: string };
        router.push(`/catalogue?nouveau=${encodeURIComponent(created.id)}`);
        return;
      }

      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string; details?: { field: string; message: string }[] };
      } | null;

      if (response.status === 401) {
        setFormError(equipmentForm.sessionExpired);
      } else if (payload?.error?.details?.length) {
        showErrors(toFieldErrors(payload.error.details), equipmentForm.fixErrors);
      } else {
        setFormError(payload?.error?.message ?? equipmentForm.unknown);
      }
    } catch {
      setFormError(equipmentForm.network);
    }
    setPending(false);
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
      {formError ? (
        <p
          role="alert"
          className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
        >
          {formError}
        </p>
      ) : null}

      <fieldset className="rounded-xl border border-line bg-white p-5">
        <legend className="float-left mb-4 w-full text-base font-semibold text-navy">
          {equipmentForm.identification}
        </legend>
        <div className="clear-both grid gap-4 sm:grid-cols-2">
          <Field name="designation" required error={errors.designation}>
            {(aria) => <input {...aria} maxLength={255} className={control} />}
          </Field>
          <Field
            name="reference"
            required
            hint={equipmentForm.referenceHint}
            error={errors.reference}
          >
            {(aria) => (
              <input
                {...aria}
                maxLength={64}
                autoCapitalize="characters"
                spellCheck={false}
                className={`${control} font-mono uppercase`}
              />
            )}
          </Field>
          <Field name="categoryId" required error={errors.categoryId}>
            {(aria) => (
              <select {...aria} defaultValue="" className={control}>
                <option value="">{equipmentForm.choose}</option>
                {options.categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field name="supplierId" error={errors.supplierId}>
            {(aria) => (
              <select {...aria} defaultValue="" className={control}>
                <option value="">{equipmentForm.notSet}</option>
                {options.suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
      </fieldset>

      <fieldset className="rounded-xl border border-line bg-white p-5">
        <legend className="float-left mb-4 w-full text-base font-semibold text-navy">
          {equipmentForm.acquisition}
        </legend>
        <div className="clear-both grid gap-4 sm:grid-cols-3">
          <Field name="acquisitionDate" error={errors.acquisitionDate}>
            {(aria) => <input {...aria} type="date" className={control} />}
          </Field>
          <Field name="locationId" error={errors.locationId}>
            {(aria) => (
              <select {...aria} defaultValue="" className={control}>
                <option value="">{equipmentForm.notSet}</option>
                {options.locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field name="status" required error={errors.status}>
            {(aria) => (
              <select {...aria} defaultValue="AVAILABLE" className={control}>
                {INITIAL_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {equipmentStatusLabels[status]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
      </fieldset>

      <fieldset className="rounded-xl border border-line bg-white p-5">
        <legend className="float-left mb-4 w-full text-base font-semibold text-navy">
          {equipmentForm.assignment}
        </legend>
        <div className="clear-both grid gap-4">
          <Field
            name="currentUserId"
            hint={equipmentForm.currentUserHint}
            error={errors.currentUserId}
            className="sm:max-w-sm"
          >
            {(aria) => (
              <select {...aria} defaultValue="" className={control}>
                <option value="">{equipmentForm.nobody}</option>
                {options.users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.fullName} ({user.username})
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field name="notes" hint={equipmentForm.notesHint} error={errors.notes}>
            {(aria) => (
              <textarea
                {...aria}
                rows={3}
                maxLength={2000}
                className={`${control} h-auto py-2`}
              />
            )}
          </Field>
        </div>
      </fieldset>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href="/catalogue"
          className="inline-flex h-11 items-center justify-center rounded-md border border-line bg-white px-4 text-base font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
        >
          {equipmentForm.cancel}
        </Link>
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-orange px-6 text-base font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 focus-visible:ring-offset-white"
        >
          {pending ? (
            <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
          ) : null}
          {pending ? equipmentForm.submitting : equipmentForm.submit}
        </button>
      </div>
    </form>
  );
}
