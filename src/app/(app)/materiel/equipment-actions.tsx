"use client";

import { toast } from "sonner";
import { Select } from "@/components/ui/select";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { buttonClass, errorClass, hintClass, inputClass } from "@/components/ui/primitives";

type Option = { id: string; name: string };

type Props = {
  equipmentId: string;
  status: string;
  isArchived: boolean;
  canWrite: boolean;
  users: Option[];
  teams: Option[];
};

type ApiErrorBody = { error?: { message?: string; details?: { message: string }[] } };

const FALLBACK_ERROR = "Impossible de joindre le serveur. Réessayez.";
const NOT_ASSIGNABLE = new Set(["LOANED", "MAINTENANCE", "BROKEN", "ARCHIVED"]);

async function readError(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
  const details = body?.error?.details;
  if (details?.length) return details.map((detail) => detail.message).join(" ");
  return body?.error?.message ?? "Une erreur est survenue.";
}

export function EquipmentActions({ equipmentId, status, isArchived, canWrite, users, teams }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [target, setTarget] = useState("");
  const [confirmArchive, setConfirmArchive] = useState(false);

  if (!canWrite) return null;

  const assignable = !isArchived && !NOT_ASSIGNABLE.has(status);

  function assign() {
    setError(null);
    setNotice(null);
    if (!target) {
      setError("Choisissez une personne ou une équipe.");
      return;
    }

    const separator = target.indexOf(":");
    const kind = target.slice(0, separator);
    const id = target.slice(separator + 1);
    const payload = kind === "user" ? { userId: id } : { teamId: id };

    startTransition(async () => {
      try {
        const response = await fetch(`/api/equipment/${equipmentId}/assign`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          setError(await readError(response));
          return;
        }

        setTarget("");
        setNotice("Matériel affecté.");
        toast.success("C'est enregistré.");
        router.refresh();
      } catch {
        setError(FALLBACK_ERROR);
        toast.error(FALLBACK_ERROR);
      }
    });
  }

  function archive() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        const response = await fetch(`/api/equipment/${equipmentId}`, { method: "DELETE" });

        if (!response.ok) {
          setError(await readError(response));
          return;
        }

        setConfirmArchive(false);
        setNotice("Matériel archivé.");
        toast.success("C'est enregistré.");
        router.refresh();
      } catch {
        setError(FALLBACK_ERROR);
        toast.error(FALLBACK_ERROR);
      }
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-sm font-semibold text-navy">Affecter</h3>
        <p className="mt-1 text-sm text-grey">
          À une personne ou à une équipe. Remplace l&apos;affectation en cours.
        </p>

        <div className="mt-3 space-y-2">
          <label htmlFor="assign-target" className="sr-only">
            Personne ou équipe
          </label>
          <Select
            id="assign-target"
            name={`assign-${equipmentId}`}
            options={[
              ...users.map((user) => ({ value: `user:${user.id}`, label: user.name })),
              ...teams.map((team) => ({ value: `team:${team.id}`, label: `Équipe · ${team.name}` })),
            ]}
            value={target}
            onValueChange={setTarget}
            disabled={!assignable || isPending}
            placeholder="Choisir une personne ou une équipe"
          />

          <button
            type="button"
            onClick={assign}
            disabled={!assignable || isPending}
            className={buttonClass("primary", "w-full")}
          >
            {isPending ? (
              <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
            ) : null}
            Affecter
          </button>

          {!assignable ? (
            <p className={hintClass}>
              Affectation indisponible : matériel emprunté, en maintenance, en panne ou archivé.
            </p>
          ) : null}
        </div>
      </div>

      <div className="border-t border-line pt-4">
        <h3 className="text-sm font-semibold text-navy">Archiver</h3>
        {isArchived ? (
          <p className="mt-1 text-sm text-grey">Ce matériel est archivé.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-grey">
              Retire le matériel du catalogue. L&apos;historique est conservé.
            </p>
            {confirmArchive ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={archive}
                  disabled={isPending}
                  className={buttonClass("danger")}
                >
                  {isPending ? "Archivage…" : "Confirmer l'archivage"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmArchive(false)}
                  disabled={isPending}
                  className={buttonClass("secondary")}
                >
                  Annuler
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmArchive(true)}
                disabled={isPending}
                className={buttonClass("secondary", "mt-3")}
              >
                Archiver le matériel
              </button>
            )}
          </>
        )}
      </div>

      {notice ? (
        <p role="status" className="text-sm font-medium text-navy">
          {notice}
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
