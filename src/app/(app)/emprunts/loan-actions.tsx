"use client";

import { toast } from "sonner";
import { Select } from "@/components/ui/select";
import type { LoanStatus, ReturnCondition } from "@prisma/client";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  buttonClass,
  Card,
  errorClass,
  hintClass,
  inputClass,
  labelClass,
} from "@/components/ui/primitives";

type EquipmentOption = { id: string; designation: string; reference: string };

type ErrorBody = { error?: { message?: string; details?: { message: string }[] } };

const FALLBACK_ERROR = "Impossible de joindre le serveur. Réessayez.";

/** Message français de l'enveloppe JSON (docs/API-CONVENTIONS.md). */
async function readError(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as ErrorBody | null;
  const details = body?.error?.details;
  if (details?.length) return details.map((detail) => detail.message).join(" ");
  return body?.error?.message ?? "Une erreur est survenue.";
}

export function RequestLoanForm({ equipment }: { equipment: EquipmentOption[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const startDate = String(data.get("startDate") ?? "");
    const endDate = String(data.get("endDate") ?? "");
    setError(null);
    setNotice(null);

    if (!startDate || !endDate) {
      setError("Indiquez les deux dates de la période.");
      return;
    }
    if (new Date(endDate) <= new Date(startDate)) {
      setError("La date de fin doit être postérieure à la date de début.");
      return;
    }

    startTransition(async () => {
      try {
        const response = await fetch("/api/loans", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            equipmentId: String(data.get("equipmentId") ?? ""),
            startDate: new Date(startDate).toISOString(),
            endDate: new Date(endDate).toISOString(),
          }),
        });

        if (!response.ok) {
          setError(await readError(response));
          return;
        }

        form.reset();
        setNotice("Demande envoyée. Elle attend la validation d'un responsable.");
        toast.success("C'est enregistré.");
        router.refresh();
      } catch {
        setError(FALLBACK_ERROR);
        toast.error(FALLBACK_ERROR);
      }
    });
  }

  return (
    <Card className="mb-6">
      <details>
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 text-base font-semibold text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
          <Plus size={18} aria-hidden />
          Demander un emprunt
        </summary>

        <div className="border-t border-line p-5">
          {equipment.length === 0 ? (
            <p className="text-sm text-grey">
              Aucun matériel disponible pour le moment. Une demande pourra être faite dès qu&apos;un
              matériel sera remis à disposition.
            </p>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label htmlFor="loan-equipment" className={labelClass}>
                  Matériel
                </label>
                <div className="mt-1">
                  <Select
                    id="loan-equipment"
                    name="equipmentId"
                    options={equipment.map((item) => ({
                      value: item.id,
                      label: `${item.designation} · ${item.reference}`,
                    }))}
                    placeholder="Choisir un matériel"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="loan-start" className={labelClass}>
                  Du
                </label>
                <input
                  id="loan-start"
                  name="startDate"
                  type="date"
                  required
                  className={`mt-1 ${inputClass}`}
                />
              </div>

              <div>
                <label htmlFor="loan-end" className={labelClass}>
                  Au
                </label>
                <input
                  id="loan-end"
                  name="endDate"
                  type="date"
                  required
                  aria-describedby="loan-dates-hint"
                  className={`mt-1 ${inputClass}`}
                />
                <p id="loan-dates-hint" className={hintClass}>
                  Période incluse dans le planning du matériel.
                </p>
              </div>

              {error ? (
                <p role="alert" className={`${errorClass} sm:col-span-2 lg:col-span-4`}>
                  {error}
                </p>
              ) : null}
              {notice ? (
                <p role="status" className="text-sm font-medium text-navy sm:col-span-2 lg:col-span-4">
                  {notice}
                </p>
              ) : null}

              <div className="sm:col-span-2 lg:col-span-4">
                <button type="submit" disabled={isPending} className={buttonClass("primary")}>
                  {isPending ? "Envoi…" : "Envoyer la demande"}
                </button>
              </div>
            </form>
          )}
        </div>
      </details>
    </Card>
  );
}

type LoanActionsProps = {
  loanId: string;
  status: LoanStatus;
  canValidate: boolean;
  canReturn: boolean;
};

export function LoanActions({ loanId, status, canValidate, canReturn }: LoanActionsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<"reject" | "return" | null>(null);
  const [reason, setReason] = useState("");
  const [condition, setCondition] = useState<ReturnCondition>("GOOD");

  function run(path: "approve" | "reject" | "return", body?: unknown) {
    setError(null);
    startTransition(async () => {
      try {
        const response = await fetch(`/api/loans/${loanId}/${path}`, {
          method: "POST",
          headers: body ? { "Content-Type": "application/json" } : undefined,
          body: body ? JSON.stringify(body) : undefined,
        });

        if (!response.ok) {
          setError(await readError(response));
          return;
        }

        setPanel(null);
        setReason("");
        toast.success("C'est enregistré.");
        router.refresh();
      } catch {
        setError(FALLBACK_ERROR);
        toast.error(FALLBACK_ERROR);
      }
    });
  }

  const rejectId = `reject-${loanId}`;
  const conditionId = `condition-${loanId}`;

  return (
    <div className="flex min-w-48 flex-col gap-2">
      {status === "PENDING" && canValidate ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isPending}
            onClick={() => run("approve")}
            className={buttonClass("primary", "h-9 px-3")}
          >
            Valider
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() => setPanel(panel === "reject" ? null : "reject")}
            aria-expanded={panel === "reject"}
            aria-controls={rejectId}
            className={buttonClass("danger", "h-9 px-3")}
          >
            Refuser
          </button>
        </div>
      ) : null}

      {status === "APPROVED" && canReturn ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isPending}
            onClick={() => setPanel(panel === "return" ? null : "return")}
            aria-expanded={panel === "return"}
            aria-controls={conditionId}
            className={buttonClass("secondary", "h-9 px-3")}
          >
            Retour
          </button>
        </div>
      ) : null}

      {status === "PENDING" && canValidate && panel === "reject" ? (
        <div id={rejectId} className="space-y-2">
          <label htmlFor={`${rejectId}-input`} className={labelClass}>
            Motif du refus
          </label>
          <input
            id={`${rejectId}-input`}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className={inputClass}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isPending || reason.trim().length < 3}
              onClick={() => run("reject", { reason: reason.trim() })}
              className={buttonClass("danger", "h-9 px-3")}
            >
              {isPending ? "Envoi…" : "Confirmer le refus"}
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => setPanel(null)}
              className={buttonClass("secondary", "h-9 px-3")}
            >
              Annuler
            </button>
          </div>
        </div>
      ) : null}

      {status === "APPROVED" && canReturn && panel === "return" ? (
        <div id={conditionId} className="space-y-2">
          <label htmlFor={`${conditionId}-select`} className={labelClass}>
            État au retour
          </label>
          <Select
            id={`${conditionId}-select`}
            name={`condition-${conditionId}`}
            options={[
              { value: "GOOD", label: "Bon état" },
              { value: "BROKEN", label: "En panne" },
            ]}
            value={condition}
            onValueChange={(value) => setCondition(value as ReturnCondition)}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isPending}
              onClick={() => run("return", { returnCondition: condition })}
              className={buttonClass("primary", "h-9 px-3")}
            >
              {isPending ? "Enregistrement…" : "Enregistrer le retour"}
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => setPanel(null)}
              className={buttonClass("secondary", "h-9 px-3")}
            >
              Annuler
            </button>
          </div>
        </div>
      ) : null}

      {isPending ? (
        <p role="status" className="text-xs text-grey">
          Mise à jour…
        </p>
      ) : null}
      {error ? (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
