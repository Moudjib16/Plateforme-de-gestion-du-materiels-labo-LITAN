"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { controlClass, Field } from "@/components/field";
import { useMessages } from "@/lib/i18n/client";
import { createLoanSchema } from "@/lib/validation/loan";

type FieldName = "startDate" | "endDate";
type FieldErrors = Partial<Record<FieldName, string>>;

type Props = { equipmentId: string; reference: string };

/**
 * LIT-10 : formulaire de demande. La validation Zod est la même que la route,
 * donc les erreurs de dates se voient sans aller-retour réseau. Le serveur
 * reste la vérité pour le chevauchement (`409 LOAN_OVERLAP`).
 */
export function LoanForm({ equipmentId, reference }: Props) {
  const router = useRouter();
  const { loans: copy } = useMessages();
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;

    const parsed = createLoanSchema.safeParse({
      ...Object.fromEntries(new FormData(form)),
      equipmentId,
    });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]);
        if ((field === "startDate" || field === "endDate") && !next[field]) {
          next[field] = issue.message;
        }
      }
      setErrors(next);
      setFormError(copy.fixErrors);
      return;
    }

    setPending(true);
    setErrors({});
    setFormError(null);
    setCreated(null);
    try {
      const response = await fetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (response.status === 201) {
        form.reset();
        setCreated(copy.created(reference));
        router.refresh();
        return;
      }

      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setFormError(
        response.status === 401
          ? copy.sessionExpired
          : payload?.error?.message ?? copy.unknown,
      );
    } catch {
      setFormError(copy.network);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-4">
      {created ? (
        <p
          role="status"
          className="mb-4 rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
        >
          {created}
        </p>
      ) : null}
      {formError ? (
        <p role="alert" className="mb-4 rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy">
          {formError}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="startDate" label={copy.startDate} required error={errors.startDate}>
          {(aria) => <input {...aria} type="date" className={controlClass} />}
        </Field>
        <Field name="endDate" label={copy.endDate} required error={errors.endDate}>
          {(aria) => <input {...aria} type="date" className={controlClass} />}
        </Field>
      </div>
      <p className="mt-2 text-sm text-grey">{copy.datesHint}</p>

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="mt-4 inline-flex h-11 items-center justify-center gap-2 rounded-md bg-orange px-6 text-base font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
      >
        {pending ? (
          <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
        ) : null}
        {pending ? copy.submitting : copy.submit}
      </button>
    </form>
  );
}
