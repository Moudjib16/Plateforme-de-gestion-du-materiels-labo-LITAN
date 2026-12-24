"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { controlClass, Field } from "@/components/field";
import { useMessages } from "@/lib/i18n/client";
import { reportFailureSchema } from "@/lib/validation/maintenance";

type FieldName = "description" | "photoUrl";
type FieldErrors = Partial<Record<FieldName, string>>;

/**
 * LIT-16 : signaler une panne depuis la fiche matériel. La validation Zod est
 * la même que la route ; le serveur reste la vérité (409 si déjà en panne).
 */
export function ReportFailureForm({ equipmentId }: { equipmentId: string }) {
  const router = useRouter();
  const { maintenance: copy } = useMessages();
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [reported, setReported] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);

    const parsed = reportFailureSchema.safeParse({
      equipmentId,
      description: String(data.get("description") ?? ""),
      photoUrl: String(data.get("photoUrl") ?? ""),
    });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]);
        if ((field === "description" || field === "photoUrl") && !next[field]) {
          next[field] = issue.message;
        }
      }
      setErrors(next);
      setFormError(copy.descriptionRequired);
      return;
    }

    setPending(true);
    setErrors({});
    setFormError(null);
    try {
      const response = await fetch("/api/interventions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      if (response.status === 201) {
        form.reset();
        setReported(true);
        router.refresh();
        return;
      }

      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setFormError(
        response.status === 401
          ? copy.sessionExpired
          : (payload?.error?.message ?? copy.unknown),
      );
    } catch {
      setFormError(copy.network);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-4">
      {reported ? (
        <p
          role="status"
          className="mb-4 rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
        >
          {copy.reported}
        </p>
      ) : null}
      {formError ? (
        <p
          role="alert"
          className="mb-4 rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
        >
          {formError}
        </p>
      ) : null}

      <Field name="description" label={copy.description} hint={copy.descriptionHint} required error={errors.description}>
        {(aria) => <textarea {...aria} rows={3} className={controlClass} />}
      </Field>

      <div className="mt-4">
        <Field name="photoUrl" label={copy.photoUrl} hint={copy.photoHint} error={errors.photoUrl}>
          {(aria) => <input {...aria} type="url" inputMode="url" className={controlClass} />}
        </Field>
      </div>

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
