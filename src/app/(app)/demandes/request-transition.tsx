"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import type { RequestStatus } from "@prisma/client";
import { useMessages } from "@/lib/i18n/client";

type Props = { requestId: string; status: RequestStatus };

const primary =
  "inline-flex h-11 items-center justify-center gap-2 rounded-md bg-orange px-4 text-sm font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2";
const secondary =
  "inline-flex h-11 items-center justify-center gap-2 rounded-md border border-orange bg-white px-4 text-sm font-medium text-navy transition-colors hover:bg-orange/10 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2";

/**
 * LIT-19 : une seule étape suivante est proposée à la fois. Le service reste
 * la vérité : une page restée ouverte sur un ancien statut reçoit 409.
 */
export function RequestTransitionActions({ requestId, status }: Props) {
  const router = useRouter();
  const { requestTransitions: copy } = useMessages();
  const SUCCESS: Partial<Record<RequestStatus, string>> = {
    APPROVED: copy.approved,
    REJECTED: copy.rejected,
    IN_PROGRESS: copy.started,
    DELIVERED: copy.delivered,
  };
  const [pending, setPending] = useState<RequestStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function move(next: RequestStatus) {
    if (pending) return;
    setPending(next);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/requests/${requestId}/transition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          setError(copy.sessionExpired);
          return;
        }
        const payload = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(payload?.error?.message ?? copy.unknown);
        return;
      }

      setSuccess(SUCCESS[next] ?? copy.unknown);
      router.refresh();
    } catch {
      setError(copy.network);
    } finally {
      setPending(null);
    }
  }

  const terminal = status === "DELIVERED" || status === "REJECTED";
  if (terminal) return null;

  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <div className="flex flex-wrap gap-2">
        {status === "PENDING" ? (
          <>
            <button
              type="button"
              onClick={() => move("APPROVED")}
              disabled={pending !== null}
              aria-busy={pending === "APPROVED"}
              className={primary}
            >
              {pending === "APPROVED" ? (
                <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
              ) : null}
              {pending === "APPROVED" ? copy.submitting : copy.validate}
            </button>
            <button
              type="button"
              onClick={() => move("REJECTED")}
              disabled={pending !== null}
              aria-busy={pending === "REJECTED"}
              className={secondary}
            >
              {pending === "REJECTED" ? (
                <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
              ) : null}
              {pending === "REJECTED" ? copy.submitting : copy.reject}
            </button>
          </>
        ) : null}

        {status === "APPROVED" ? (
          <button
            type="button"
            onClick={() => move("IN_PROGRESS")}
            disabled={pending !== null}
            aria-busy={pending === "IN_PROGRESS"}
            className={primary}
          >
            {pending === "IN_PROGRESS" ? (
              <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
            ) : null}
            {pending === "IN_PROGRESS" ? copy.submitting : copy.start}
          </button>
        ) : null}

        {status === "IN_PROGRESS" ? (
          <button
            type="button"
            onClick={() => move("DELIVERED")}
            disabled={pending !== null}
            aria-busy={pending === "DELIVERED"}
            className={primary}
          >
            {pending === "DELIVERED" ? (
              <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
            ) : null}
            {pending === "DELIVERED" ? copy.submitting : copy.deliver}
          </button>
        ) : null}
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
