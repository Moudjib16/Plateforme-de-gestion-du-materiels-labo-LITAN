"use client";

import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonClass, errorClass, inputClass, labelClass } from "@/components/ui/primitives";
import { Select } from "@/components/ui/select";

async function postJson(url: string, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | { error?: { message?: string } }
      | null;
    throw new Error(payload?.error?.message ?? "L'enregistrement a échoué. Réessayez.");
  }
  return response.json();
}

const compactInput =
  "h-9 rounded-md border border-grey bg-white px-2 text-sm text-navy placeholder:text-grey focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy";

export function CreateComponentForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError(undefined);
    setDone(false);

    startTransition(async () => {
      try {
        await postJson("/api/components", {
          name: String(data.get("name") ?? ""),
          type: String(data.get("type") ?? ""),
          quantity: Number(data.get("quantity") ?? 0),
          minThreshold: Number(data.get("minThreshold") ?? 0),
        });
        form.reset();
        setDone(true);
        toast.success("C'est enregistré.");
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "L'enregistrement a échoué.");
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h2 className="text-lg font-semibold text-navy">Nouveau composant</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="component-name" className={labelClass}>
            Nom
          </label>
          <input
            id="component-name"
            name="name"
            required
            maxLength={255}
            aria-describedby={error ? "component-create-error" : undefined}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="component-type" className={labelClass}>
            Type
          </label>
          <input id="component-type" name="type" required maxLength={120} className={inputClass} />
        </div>
        <div>
          <label htmlFor="component-quantity" className={labelClass}>
            Quantité initiale
          </label>
          <input
            id="component-quantity"
            name="quantity"
            type="number"
            min={0}
            step={1}
            defaultValue={0}
            required
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="component-threshold" className={labelClass}>
            Seuil d&apos;alerte
          </label>
          <input
            id="component-threshold"
            name="minThreshold"
            type="number"
            min={0}
            step={1}
            defaultValue={0}
            required
            className={inputClass}
          />
        </div>
      </div>

      {error ? (
        <p id="component-create-error" role="alert" className={errorClass}>
          {error}
        </p>
      ) : null}
      {done ? (
        <p role="status" className="text-sm text-grey">
          Composant ajouté.
        </p>
      ) : null}

      <button type="submit" disabled={pending} aria-busy={pending} className={buttonClass("primary")}>
        {pending ? "Enregistrement…" : "Ajouter le composant"}
      </button>
    </form>
  );
}

export function MovementForm({
  componentId,
  compact = false,
}: {
  componentId: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);

  const fieldClass = compact ? compactInput : inputClass;
  const labelClassFor = compact ? "sr-only" : labelClass;
  const prefix = `movement-${componentId}`;

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError(undefined);
    setDone(false);

    startTransition(async () => {
      try {
        await postJson(`/api/components/${componentId}/movements`, {
          type: String(data.get("type") ?? "IN"),
          quantity: Number(data.get("quantity") ?? 0),
          note: String(data.get("note") ?? ""),
        });
        form.reset();
        setDone(true);
        toast.success("C'est enregistré.");
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Le mouvement a échoué.");
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className={compact ? "flex flex-wrap items-end gap-2" : "space-y-4"}>
      <div className={compact ? "" : "grid gap-4 sm:grid-cols-3"}>
        <div>
          <label htmlFor={`${prefix}-type`} className={labelClassFor}>
            Mouvement
          </label>
          <Select
            id={`${prefix}-type`}
            name="type"
            options={[
              { value: "IN", label: "Entrée" },
              { value: "OUT", label: "Sortie" },
            ]}
            defaultValue="IN"
            className={compact ? "w-28" : undefined}
          />
        </div>
        <div>
          <label htmlFor={`${prefix}-quantity`} className={labelClassFor}>
            Quantité
          </label>
          <input
            id={`${prefix}-quantity`}
            name="quantity"
            type="number"
            min={1}
            step={1}
            required
            className={compact ? `${fieldClass} w-20` : fieldClass}
          />
        </div>
        <div>
          <label htmlFor={`${prefix}-note`} className={labelClassFor}>
            Note (facultatif)
          </label>
          <input
            id={`${prefix}-note`}
            name="note"
            maxLength={500}
            aria-describedby={error ? `${prefix}-error` : undefined}
            className={compact ? `${fieldClass} w-40` : fieldClass}
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className={buttonClass(compact ? "secondary" : "primary", compact ? "h-9 px-3" : "")}
      >
        {pending ? "Enregistrement…" : compact ? "Valider" : "Enregistrer le mouvement"}
      </button>

      {error ? (
        <p id={`${prefix}-error`} role="alert" className={`${errorClass} w-full`}>
          {error}
        </p>
      ) : null}
      {done ? (
        <p role="status" className="w-full text-xs text-grey">
          Mouvement enregistré.
        </p>
      ) : null}
    </form>
  );
}
