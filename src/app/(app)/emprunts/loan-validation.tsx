"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { controlClass } from "@/components/field";
import { useMessages } from "@/lib/i18n/client";

type Props = { loanId: string; reference: string; requester: string };

type ApiErrorBody = { error?: { message?: string } };

function errorMessage(body: unknown, fallback: string): string {
  return (body as ApiErrorBody | null)?.error?.message ?? fallback;
}

/** LIT-11 : valider ou refuser une demande, avec motif obligatoire au refus. */
export function LoanValidationActions({ loanId, reference, requester }: Props) {
  const router = useRouter();
  const { loanValidation: copy } = useMessages();
  const [pending, setPending] = useState<"approve" | "reject" | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function approve() {
    if (pending) return;
    setPending("approve");
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/loans/${loanId}/approve`, { method: "POST" });
      if (!response.ok) {
        setError(errorMessage(await response.json().catch(() => null), copy.unknown));
        return;
      }
      setSuccess(copy.approved);
      router.refresh();
    } catch {
      setError(copy.network);
    } finally {
      setPending(null);
    }
  }

  async function reject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setError(copy.reasonRequired);
      return;
    }

    setPending("reject");
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/loans/${loanId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: trimmed }),
      });
      if (!response.ok) {
        setError(errorMessage(await response.json().catch(() => null), copy.unknown));
        return;
      }
      setReason("");
      setRejecting(false);
      setSuccess(copy.rejected);
      router.refresh();
    } catch {
      setError(copy.network);
    } finally {
      setPending(null);
    }
  }

  if (!rejecting) {
    return (
      <div className="flex flex-col items-stretch gap-2 sm:items-end">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={approve}
            disabled={pending !== null}
            aria-busy={pending === "approve"}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-orange px-4 text-sm font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
          >
            {pending === "approve" ? (
              <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
            ) : null}
            {copy.approve}
          </button>
          <button
            type="button"
            onClick={() => {
              setRejecting(true);
              setError(null);
            }}
            disabled={pending !== null}
            className="inline-flex h-11 items-center justify-center rounded-md border border-orange bg-white px-4 text-sm font-medium text-navy transition-colors hover:bg-orange/10 disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
          >
            {copy.reject}
          </button>
        </div>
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
      </div>
    );
  }

  return (
    <form onSubmit={reject} noValidate className="w-full max-w-sm space-y-2 sm:items-end">
      <label htmlFor={`reason-${loanId}`} className="block text-sm font-medium text-navy">
        {copy.rejectReason} · {reference} · {requester}
      </label>
      <textarea
        id={`reason-${loanId}`}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        rows={2}
        autoFocus
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `reason-error-${loanId}` : undefined}
        className={controlClass}
      />
      {error ? (
        <p id={`reason-error-${loanId}`} role="alert" className="text-sm font-medium text-navy">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending !== null}
          aria-busy={pending === "reject"}
          className="inline-flex h-11 items-center gap-2 rounded-md border border-orange bg-white px-4 text-sm font-medium text-navy transition-colors hover:bg-orange/10 disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
        >
          {pending === "reject" ? (
            <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
          ) : null}
          {copy.rejectSubmit}
        </button>
        <button
          type="button"
          onClick={() => {
            setRejecting(false);
            setReason("");
            setError(null);
          }}
          disabled={pending !== null}
          className="inline-flex h-11 items-center rounded-md border border-line bg-white px-4 text-sm font-medium text-navy transition-colors hover:border-orange disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
        >
          {copy.cancel}
        </button>
      </div>
    </form>
  );
}
