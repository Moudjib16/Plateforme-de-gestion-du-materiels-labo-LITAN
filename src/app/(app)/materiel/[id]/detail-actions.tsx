"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { equipmentDetail } from "@/lib/i18n/fr";

type Props = { id: string; reference: string; archived: boolean };

/** LIT-05 : archiver (DELETE) et restaurer (POST …/restore), sans rechargement complet. */
export function DetailActions({ id, reference, archived }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: "archive" | "restore") {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(
        action === "archive" ? `/api/equipment/${id}` : `/api/equipment/${id}/restore`,
        { method: action === "archive" ? "DELETE" : "POST" },
      );
      if (response.status === 401) {
        setError(equipmentDetail.sessionExpired);
        return;
      }
      if (!response.ok) {
        setError(action === "archive" ? equipmentDetail.archiveFailed : equipmentDetail.restoreFailed);
        return;
      }
      setConfirming(false);
      router.refresh();
    } catch {
      setError(action === "archive" ? equipmentDetail.archiveFailed : equipmentDetail.restoreFailed);
    } finally {
      setPending(false);
    }
  }

  const label = archived ? equipmentDetail.restore : equipmentDetail.archive;

  if (!confirming) {
    return (
      <div className="flex flex-col items-end gap-2">
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className={
            archived
              ? "inline-flex h-11 items-center rounded-md bg-orange px-4 text-base font-medium text-navy transition-opacity hover:opacity-90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
              : "inline-flex h-11 items-center rounded-md border border-line px-4 text-base font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
          }
        >
          {label}
        </button>
        {error ? (
          <p role="alert" className="text-sm font-medium text-navy">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={label}
      className="rounded-xl border border-line bg-white p-4 text-right"
    >
      <p className="text-sm text-navy">
        {archived ? equipmentDetail.confirmRestore(reference) : equipmentDetail.confirmArchive(reference)}
      </p>
      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => run(archived ? "restore" : "archive")}
          disabled={pending}
          aria-busy={pending}
          className="inline-flex h-11 items-center rounded-md bg-orange px-4 text-base font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
        >
          {pending
            ? archived
              ? equipmentDetail.restoring
              : equipmentDetail.archiving
            : equipmentDetail.confirm}
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          disabled={pending}
          className="inline-flex h-11 items-center rounded-md border border-line px-4 text-base font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
        >
          {equipmentDetail.cancel}
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm font-medium text-navy">
          {error}
        </p>
      ) : null}
    </div>
  );
}
