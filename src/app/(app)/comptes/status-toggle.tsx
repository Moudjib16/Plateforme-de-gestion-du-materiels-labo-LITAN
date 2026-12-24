"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useMessages } from "@/lib/i18n/client";

const button =
  "inline-flex h-11 items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy disabled:cursor-progress disabled:opacity-60";

/** Désactive (avec confirmation) ou réactive un compte. Le serveur garde le dernier mot (409). */
export function StatusToggle({
  id,
  username,
  isActive,
}: {
  id: string;
  username: string;
  isActive: boolean;
}) {
  const router = useRouter();
  const { accounts } = useMessages();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function apply(next: boolean) {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: next }),
      });
      if (response.ok) {
        setConfirming(false);
        router.refresh();
      } else if (response.status === 401) {
        setError(accounts.sessionExpired);
      } else {
        const payload = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(payload?.error?.message ?? accounts.unknown);
      }
    } catch {
      setError(accounts.network);
    }
    setPending(false);
  }

  const spinner = pending ? (
    <Loader2 size={14} aria-hidden className="animate-spin motion-reduce:animate-none" />
  ) : null;

  return (
    <div className="flex flex-col gap-1 sm:items-end">
      {!isActive ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => apply(true)}
          className={`${button} border-line bg-white text-navy hover:border-orange`}
        >
          {spinner}
          {accounts.reactivate}
        </button>
      ) : confirming ? (
        <div className="flex flex-wrap gap-2 sm:justify-end">
          <p className="w-full text-sm sm:text-right text-navy">{accounts.confirmDeactivate(username)}</p>
          <button
            type="button"
            disabled={pending}
            onClick={() => setConfirming(false)}
            className={`${button} border-line bg-white text-navy hover:border-orange`}
          >
            {accounts.cancel}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => apply(false)}
            autoFocus
            className={`${button} border-orange bg-orange text-navy hover:opacity-90`}
          >
            {spinner}
            {accounts.confirm}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className={`${button} border-line bg-white text-navy hover:border-orange`}
        >
          {accounts.deactivate}
        </button>
      )}
      {error ? (
        <p role="alert" className="max-w-xs text-sm sm:text-right font-medium text-navy">
          {error}
        </p>
      ) : null}
    </div>
  );
}
