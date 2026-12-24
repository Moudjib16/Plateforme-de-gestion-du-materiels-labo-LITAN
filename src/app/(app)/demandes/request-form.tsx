"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { RequestType } from "@prisma/client";
import { controlClass, Field } from "@/components/field";
import { useMessages } from "@/lib/i18n/client";
import { createRequestSchema, REQUEST_TYPES } from "@/lib/validation/request";

type FieldName = "type" | "itemLabel" | "componentId" | "quantity" | "justification";
type FieldErrors = Partial<Record<FieldName, string>>;
type ComponentOption = { id: string; name: string; type: string; quantity: number };

// Ordre du formulaire : sert à placer le focus sur la première erreur.
const FIELD_ORDER: FieldName[] = ["type", "itemLabel", "componentId", "quantity", "justification"];

function toFieldErrors(issues: readonly { field: string; message: string }[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of issues) {
    const field = issue.field as FieldName;
    if (FIELD_ORDER.includes(field) && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

type Props = { components: ComponentOption[] };

/**
 * LIT-18 : le même schéma Zod que la route valide la saisie avant l'envoi ;
 * les erreurs de type, de justification ou de quantité s'affichent sans
 * aller-retour réseau. Le serveur reste la vérité pour le composant visé.
 */
export function RequestForm({ components }: Props) {
  const router = useRouter();
  const { requestTypeLabels, requests: copy } = useMessages();
  const formRef = useRef<HTMLFormElement>(null);
  const [type, setType] = useState<"" | RequestType>("");
  const [itemLabel, setItemLabel] = useState("");
  const [componentId, setComponentId] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function showErrors(next: FieldErrors, message: string) {
    setErrors(next);
    setFormError(message);
    const first = FIELD_ORDER.find((field) => next[field]);
    if (first) formRef.current?.querySelector<HTMLElement>(`#${first}`)?.focus();
  }

  function resetForm(form: HTMLFormElement) {
    form.reset();
    setType("");
    setItemLabel("");
    setComponentId("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;

    const parsed = createRequestSchema.safeParse(Object.fromEntries(new FormData(form)));
    if (!parsed.success) {
      showErrors(
        toFieldErrors(
          parsed.error.issues.map((issue) => ({
            field: issue.path.map(String).join("."),
            message: issue.message,
          })),
        ),
        copy.fixErrors,
      );
      return;
    }

    setPending(true);
    setErrors({});
    setFormError(null);
    setSuccess(null);
    try {
      const response = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (response.status === 201) {
        resetForm(form);
        setSuccess(copy.created(parsed.data.itemLabel));
        router.refresh();
        return;
      }

      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string; details?: { field: string; message: string }[] };
      } | null;

      if (response.status === 401) {
        setFormError(copy.sessionExpired);
      } else if (payload?.error?.details?.length) {
        showErrors(toFieldErrors(payload.error.details), copy.fixErrors);
      } else {
        setFormError(payload?.error?.message ?? copy.unknown);
      }
    } catch {
      setFormError(copy.network);
    } finally {
      setPending(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
      {success ? (
        <p
          role="status"
          className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
        >
          {success}
        </p>
      ) : null}
      {formError ? (
        <p
          role="alert"
          className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
        >
          {formError}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="type" label={copy.type} required hint={copy.typeHint} error={errors.type}>
          {(aria) => (
            <select
              {...aria}
              value={type}
              onChange={(event) => {
                setType(event.target.value as "" | RequestType);
                setComponentId("");
              }}
              className={controlClass}
            >
              <option value="">{copy.chooseType}</option>
              {REQUEST_TYPES.map((value) => (
                <option key={value} value={value}>
                  {requestTypeLabels[value]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field name="itemLabel" label={copy.itemLabel} required hint={copy.itemLabelHint} error={errors.itemLabel}>
          {(aria) => (
            <input
              {...aria}
              value={itemLabel}
              onChange={(event) => setItemLabel(event.target.value)}
              maxLength={200}
              className={controlClass}
            />
          )}
        </Field>

        {type === "REPLENISHMENT" ? (
          <Field
            name="componentId"
            label={copy.componentId}
            required
            hint={components.length === 0 ? copy.noComponent : copy.componentHint}
            error={errors.componentId}
            className="sm:col-span-2"
          >
            {(aria) => (
              <select
                {...aria}
                value={componentId}
                disabled={components.length === 0}
                onChange={(event) => {
                  const next = event.target.value;
                  setComponentId(next);
                  if (next && itemLabel.trim() === "") {
                    const component = components.find((row) => row.id === next);
                    if (component) setItemLabel(component.name);
                  }
                }}
                className={controlClass}
              >
                <option value="">{copy.chooseComponent}</option>
                {components.map((component) => (
                  <option key={component.id} value={component.id}>
                    {copy.componentOption(component.name, component.type, component.quantity)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ) : null}

        <Field name="quantity" label={copy.quantity} required error={errors.quantity}>
          {(aria) => (
            <input
              {...aria}
              type="number"
              min={1}
              max={100000}
              step={1}
              inputMode="numeric"
              className={controlClass}
            />
          )}
        </Field>
        <Field
          name="justification"
          label={copy.justification}
          required
          hint={copy.justificationHint}
          error={errors.justification}
          className="sm:col-span-2"
        >
          {(aria) => (
            <textarea
              {...aria}
              rows={3}
              maxLength={2000}
              className={`${controlClass} h-auto py-2`}
            />
          )}
        </Field>
      </div>

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-orange px-6 text-base font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
      >
        {pending ? (
          <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
        ) : null}
        {pending ? copy.submitting : copy.submit}
      </button>
    </form>
  );
}
