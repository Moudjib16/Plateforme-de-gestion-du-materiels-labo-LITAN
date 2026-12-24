"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { controlClass, Field } from "@/components/field";
import { maintenancePlans as copy } from "@/lib/i18n/maintenance-plans";
import { completePlanSchema, createPlanSchema } from "@/lib/validation/maintenance-plan";

type EquipmentOption = { id: string; reference: string; designation: string };

type ApiErrorBody = { error?: { message?: string; details?: { field?: string; message: string }[] } };

function readError(body: unknown): string | null {
  const error = (body as ApiErrorBody | null)?.error;
  if (!error) return null;
  const details = error.details?.map((detail) => detail.message).filter(Boolean);
  return details?.length ? details.join(" ") : (error.message ?? copy.unknown);
}

export function CreatePlanForm({ equipment }: { equipment: EquipmentOption[] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ equipmentId?: string; intervalMonths?: string }>({});
  const [created, setCreated] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const parsed = createPlanSchema.safeParse({
      equipmentId: String(data.get("equipmentId") ?? ""),
      intervalMonths: String(data.get("intervalMonths") ?? ""),
    });
    if (!parsed.success) {
      const next: { equipmentId?: string; intervalMonths?: string } = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]);
        if ((field === "equipmentId" || field === "intervalMonths") && !next[field]) next[field] = issue.message;
      }
      setFieldErrors(next);
      setError(copy.unknown);
      return;
    }

    setPending(true);
    setError(null);
    setFieldErrors({});
    setCreated(false);
    try {
      const response = await fetch("/api/maintenance-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (response.status === 201) {
        form.reset();
        setCreated(true);
        router.refresh();
        return;
      }
      setError(readError(await response.json().catch(() => null)) ?? copy.unknown);
    } catch {
      setError(copy.network);
    } finally {
      setPending(false);
    }
  }

  if (equipment.length === 0) {
    return <p className="text-sm text-grey">{copy.listEmpty}</p>;
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {created ? (
        <p role="status" className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy">
          {copy.created}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy">
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Field name="equipmentId" label={copy.equipment} required error={fieldErrors.equipmentId}>
          {(aria) => (
            <select {...aria} className={controlClass} defaultValue="">
              <option value="" disabled>
                {copy.equipmentPlaceholder}
              </option>
              {equipment.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.reference} - {item.designation}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field name="intervalMonths" label={copy.interval} hint={copy.intervalHint} required error={fieldErrors.intervalMonths}>
          {(aria) => <input {...aria} type="number" min={1} max={60} defaultValue={6} className={controlClass} />}
        </Field>
      </div>

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="inline-flex h-11 items-center gap-2 rounded-md bg-orange px-5 text-base font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
      >
        {pending ? <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" /> : null}
        {pending ? copy.creating : copy.create}
      </button>
    </form>
  );
}

export function PlanActions({
  planId,
  reference,
  due,
}: {
  planId: string;
  reference: string;
  due: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "complete" | "confirmDeactivate">("idle");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ result?: string; cost?: string }>({});
  const [notice, setNotice] = useState<string | null>(null);

  async function submitComplete(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const parsed = completePlanSchema.safeParse({
      result: String(data.get("result") ?? ""),
      technician: String(data.get("technician") ?? ""),
      cost: String(data.get("cost") ?? ""),
    });
    if (!parsed.success) {
      const next: { result?: string; cost?: string } = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]);
        if ((field === "result" || field === "cost") && !next[field]) next[field] = issue.message;
      }
      setFieldErrors(next);
      setError(next.result ?? next.cost ?? copy.resultRequired);
      return;
    }

    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      const response = await fetch(`/api/maintenance-plans/${planId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (response.ok) {
        form.reset();
        setMode("idle");
        setNotice(copy.completed);
        router.refresh();
        return;
      }
      setError(readError(await response.json().catch(() => null)) ?? copy.unknown);
    } catch {
      setError(copy.network);
    } finally {
      setPending(false);
    }
  }

  async function deactivate() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/maintenance-plans/${planId}`, { method: "DELETE" });
      if (response.ok) {
        setMode("idle");
        setNotice(copy.deactivated);
        router.refresh();
        return;
      }
      setError(readError(await response.json().catch(() => null)) ?? copy.unknown);
    } catch {
      setError(copy.network);
    } finally {
      setPending(false);
    }
  }

  if (mode === "complete") {
    return (
      <form onSubmit={submitComplete} noValidate className="w-full max-w-sm space-y-3">
        <p className="text-sm font-medium text-navy">
          {copy.complete} - {reference}
        </p>
        {error ? (
          <p role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-3 text-sm text-navy">
            {error}
          </p>
        ) : null}
        <Field name="result" label={copy.result} hint={copy.resultHint} required error={fieldErrors.result}>
          {(aria) => <textarea {...aria} rows={2} className={controlClass} />}
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field name="technician" label={copy.technician}>
            {(aria) => <input {...aria} className={controlClass} />}
          </Field>
          <Field name="cost" label={copy.cost} error={fieldErrors.cost}>
            {(aria) => <input {...aria} inputMode="decimal" className={controlClass} />}
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={pending}
            aria-busy={pending}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-orange px-4 text-sm font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
          >
            {pending ? <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" /> : null}
            {copy.completeSubmit}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("idle");
              setError(null);
              setFieldErrors({});
            }}
            disabled={pending}
            className="inline-flex h-10 items-center rounded-md border border-line bg-white px-4 text-sm font-medium text-navy transition-colors hover:border-orange disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
          >
            {copy.cancel}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setMode("complete");
            setNotice(null);
            setError(null);
          }}
          className={`inline-flex h-9 items-center rounded-md px-3 text-sm font-medium transition-opacity hover:opacity-90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 ${
            due ? "bg-orange text-navy" : "border border-line bg-white text-navy hover:border-orange"
          }`}
        >
          {copy.complete}
        </button>
        {mode === "confirmDeactivate" ? (
          <>
            <button
              type="button"
              onClick={deactivate}
              disabled={pending}
              className="inline-flex h-9 items-center rounded-md border border-orange bg-white px-3 text-sm font-medium text-orange hover:bg-orange/10 disabled:opacity-60"
            >
              {copy.deactivate}
            </button>
            <button
              type="button"
              onClick={() => setMode("idle")}
              disabled={pending}
              className="inline-flex h-9 items-center rounded-md border border-line bg-white px-3 text-sm font-medium text-navy hover:border-orange disabled:opacity-60"
            >
              {copy.cancel}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setMode("confirmDeactivate")}
            className="inline-flex h-9 items-center rounded-md border border-line bg-white px-3 text-sm font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
          >
            {copy.deactivate}
          </button>
        )}
      </div>
      {notice ? <p role="status" className="text-xs font-medium text-navy">{notice}</p> : null}
      {error ? <p role="alert" className="text-sm font-medium text-navy">{error}</p> : null}
    </div>
  );
}
