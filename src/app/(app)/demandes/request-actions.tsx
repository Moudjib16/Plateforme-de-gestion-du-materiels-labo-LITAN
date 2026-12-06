"use client";

import { toast } from "sonner";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { RequestStatus } from "@prisma/client";
import { buttonClass, errorClass, inputClass, labelClass } from "@/components/ui/primitives";
import { Select } from "@/components/ui/select";
import { ConfirmButton } from "@/components/ui/confirm-button";

const TYPES = [
  { value: "NEW_EQUIPMENT", label: "Nouveau matériel" },
  { value: "REPLENISHMENT", label: "Réapprovisionnement" },
] as const;

const NEXT_ACTIONS: Partial<
  Record<RequestStatus, { status: RequestStatus; label: string }[]>
> = {
  PENDING: [
    { status: "APPROVED", label: "Approuver" },
    { status: "REJECTED", label: "Refuser" },
  ],
  APPROVED: [{ status: "IN_PROGRESS", label: "Démarrer" }],
  IN_PROGRESS: [{ status: "DELIVERED", label: "Marquer livrée" }],
};

type ApiErrorBody = {
  error?: { message?: string; details?: { message: string }[] };
};

/** Message d'erreur lisible : les détails Zod priment sur le message générique. */
function readError(body: unknown, fallback: string): string {
  const error = (body as ApiErrorBody | null)?.error;
  if (!error) return fallback;
  const details = error.details?.map((detail) => detail.message).filter(Boolean);
  return details && details.length > 0 ? details.join(" ") : (error.message ?? fallback);
}

export function RequestForm({ onDone }: { onDone?: () => void } = {}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = {
      type: String(data.get("type") ?? ""),
      itemLabel: String(data.get("itemLabel") ?? "").trim(),
      justification: String(data.get("justification") ?? "").trim(),
      quantity: Number(data.get("quantity")),
    };

    startTransition(async () => {
      setError(null);
      try {
        const response = await fetch("/api/requests", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!response.ok) {
          setError(
            readError(await response.json().catch(() => null), "La demande n'a pas pu être envoyée."),
          );
          return;
        }
        form.reset();
        toast.success("C'est enregistré.");
        onDone?.();
        router.refresh();
      } catch {
        setError("Impossible de joindre le serveur. Réessayez.");
        toast.error("Impossible de joindre le serveur. Réessayez.");
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <h2 className="text-base font-semibold text-navy">Nouvelle demande</h2>

      {error ? (
        <p role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-3 text-sm text-navy">
          {error}
        </p>
      ) : null}

      <div>
        <label htmlFor="request-type" className={labelClass}>
          Type
        </label>
        <div className="mt-1">
          <Select id="request-type" name="type" options={[...TYPES]} defaultValue="NEW_EQUIPMENT" />
        </div>
      </div>

      <div>
        <label htmlFor="request-item" className={labelClass}>
          Objet demandé
        </label>
        <input
          id="request-item"
          name="itemLabel"
          required
          minLength={3}
          maxLength={120}
          placeholder="Oscilloscope, gants nitrile…"
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="request-justification" className={labelClass}>
          Justification
        </label>
        <textarea
          id="request-justification"
          name="justification"
          required
          minLength={3}
          maxLength={2000}
          rows={4}
          className={`${inputClass} h-auto min-h-24 py-2`}
        />
      </div>

      <div>
        <label htmlFor="request-quantity" className={labelClass}>
          Quantité
        </label>
        <input
          id="request-quantity"
          name="quantity"
          type="number"
          min={1}
          step={1}
          defaultValue={1}
          required
          className={inputClass}
        />
      </div>

      <button type="submit" disabled={pending} aria-busy={pending} className={buttonClass("primary")}>
        {pending ? (
          <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
        ) : null}
        {pending ? "Envoi…" : "Envoyer la demande"}
      </button>
    </form>
  );
}

export function TransitionButtons({
  id,
  itemLabel,
  status,
}: {
  id: string;
  itemLabel: string;
  status: RequestStatus;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const actions = NEXT_ACTIONS[status] ?? [];

  if (actions.length === 0) return null;

  function move(nextStatus: RequestStatus) {
    startTransition(async () => {
      setError(null);
      try {
        const response = await fetch(`/api/requests/${id}/transition`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        });
        if (!response.ok) {
          setError(
            readError(
              await response.json().catch(() => null),
              "Le changement d'état a échoué.",
            ),
          );
          return;
        }
        toast.success("C'est enregistré.");
        router.refresh();
      } catch {
        setError("Impossible de joindre le serveur. Réessayez.");
        toast.error("Impossible de joindre le serveur. Réessayez.");
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        {actions.map((action) => (
          <ConfirmButton
            key={action.status}
            label={action.label}
            title={`${action.label} la demande ?`}
            description={itemLabel}
            confirmLabel={action.label}
            variant={action.status === "REJECTED" ? "danger" : "secondary"}
            disabled={pending}
            onConfirm={() => move(action.status)}
          />
        ))}
      </div>
      {error ? (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
