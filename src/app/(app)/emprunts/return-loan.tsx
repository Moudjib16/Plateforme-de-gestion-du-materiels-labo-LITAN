"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useMessages } from "@/lib/i18n/client";

type Props = { loanId: string; reference: string; designation: string };

type ApiErrorBody = { error?: { message?: string } };

function errorMessage(body: unknown, fallback: string): string {
  return (body as ApiErrorBody | null)?.error?.message ?? fallback;
}

/** LIT-12 : saisir l'état au retour et remettre le matériel disponible (ou en panne). */
export function ReturnLoanActions({ loanId, reference, designation }: Props) {
  const router = useRouter();
  const { loanReturn: copy } = useMessages();
  const [condition, setCondition] = useState<"GOOD" | "BROKEN">("GOOD");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/loans/${loanId}/return`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ returnCondition: condition }),
      });
      if (!response.ok) {
        setError(errorMessage(await response.json().catch(() => null), copy.unknown));
        return;
      }
      setSuccess(
        condition === "GOOD" ? copy.returnedGood(reference) : copy.returnedBroken(reference),
      );
      router.refresh();
    } catch {
      setError(copy.network);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="w-full max-w-sm space-y-3">
      <fieldset>
        <legend className="text-sm font-medium text-navy">
          {copy.condition} · {designation}
        </legend>
        <div className="mt-1 flex flex-wrap gap-4 text-sm text-navy">
          <label className="inline-flex min-h-11 items-center gap-2">
            <input
              type="radio"
              name={`condition-${loanId}`}
              value="GOOD"
              checked={condition === "GOOD"}
              onChange={() => setCondition("GOOD")}
              className="size-5 accent-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
            />
            {copy.good}
          </label>
          <label className="inline-flex min-h-11 items-center gap-2">
            <input
              type="radio"
              name={`condition-${loanId}`}
              value="BROKEN"
              checked={condition === "BROKEN"}
              onChange={() => setCondition("BROKEN")}
              className="size-5 accent-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
            />
            {copy.broken}
          </label>
        </div>
        <p className="mt-1 text-xs text-grey">{copy.hint}</p>
      </fieldset>

      {error ? (
        <p role="alert" className="text-sm font-medium text-navy">
          {error}
        </p>
      ) : null}
      {success ? (
        <p role="status" className="text-sm font-medium text-navy">
          {success}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-orange px-4 text-sm font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
      >
        {pending ? (
          <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
        ) : null}
        {pending ? copy.submitting : copy.submit}
      </button>
    </form>
  );
}
