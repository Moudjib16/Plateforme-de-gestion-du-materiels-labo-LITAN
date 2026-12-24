"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useMessages } from "@/lib/i18n/client";

/** LIT-23 : désactiver ou réactiver un plan préventif. */
export function PlanToggle({ planId, isActive }: { planId: string; isActive: boolean }) {
  const router = useRouter();
  const { preventivePlans: copy } = useMessages();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/maintenance-plans/${planId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !isActive }),
      });

      if (response.ok) {
        router.refresh();
        return;
      }

      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setError(
        response.status === 401 ? copy.sessionExpired : (payload?.error?.message ?? copy.unknown),
      );
    } catch {
      setError(copy.network);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-busy={pending}
        className="inline-flex h-11 items-center gap-1.5 rounded-md border border-line bg-white px-4 text-sm font-medium text-navy transition-colors hover:border-orange disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
      >
        {pending ? (
          <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
        ) : null}
        {isActive ? copy.deactivate : copy.reactivate}
      </button>
      {error ? (
        <p role="alert" className="text-sm text-navy">
          {error}
        </p>
      ) : null}
    </div>
  );
}
