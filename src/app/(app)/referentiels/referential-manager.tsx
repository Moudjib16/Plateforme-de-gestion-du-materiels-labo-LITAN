"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMessages } from "@/lib/i18n/client";

export type ReferentialItem = {
  id: string;
  name: string;
  contact: string | null;
  isArchived: boolean;
  usage: number;
};

type Props = { segment: "categories" | "locations" | "suppliers"; label: string; rows: ReferentialItem[] };

const button =
  "inline-flex h-11 items-center rounded-md border border-line px-3 text-sm font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy disabled:cursor-not-allowed disabled:opacity-60";
const primary =
  "inline-flex h-11 items-center rounded-md bg-orange px-4 text-base font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy";

/** LIT-06 : ajouter, archiver, restaurer, supprimer — la suppression d'une entrée utilisée est refusée par l'API. */
export function ReferentialManager({ segment, label, rows }: Props) {
  const router = useRouter();
  const { referentials } = useMessages();
  const [name, setName] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);

  async function send(path: string, method: string, body?: unknown, success?: string, key = path) {
    setPending(key);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(path, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (response.status === 401) {
        setError(referentials.sessionExpired);
        return;
      }
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: { code?: string; message?: string; details?: { message: string }[] } }
          | null;
        setError(payload?.error?.details?.[0]?.message ?? payload?.error?.message ?? referentials.unknown);
        return;
      }
      if (success) setMessage(success);
      setConfirmingDelete(null);
      setName("");
      router.refresh();
    } catch {
      setError(referentials.network);
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="rounded-xl border border-line bg-white p-5">
      <h2 className="text-lg font-semibold text-navy">{label}</h2>

      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          void send(`/api/${segment}`, "POST", { name }, referentials.created(name));
        }}
      >
        <div className="flex-1">
          <label htmlFor={`${segment}-name`} className="block text-sm font-medium text-navy">
            {referentials.name}
          </label>
          <input
            id={`${segment}-name`}
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={120}
            className="mt-1 h-11 w-full rounded-md border border-grey bg-white px-3 text-base text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
          />
        </div>
        <button type="submit" disabled={pending !== null || name.trim() === ""} className={primary}>
          {pending === `/api/${segment}` ? referentials.creating : referentials.create}
        </button>
      </form>

      {error ? (
        <p role="alert" className="mt-3 rounded-md border-l-4 border-orange bg-orange/10 p-3 text-sm text-navy">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="mt-3 text-sm text-navy">
          {message}
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p className="mt-4 text-grey">{referentials.empty}</p>
      ) : (
        <div className="-mx-1 mt-4 overflow-x-auto px-1">
          <table className="table-stack w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-grey">
                <th scope="col" className="py-2 pr-4 font-medium">{referentials.name}</th>
                <th scope="col" className="py-2 pr-4 font-medium">{referentials.usage}</th>
                <th scope="col" className="py-2 pr-4 font-medium">{referentials.state}</th>
                <th scope="col" className="py-2 font-medium">{referentials.actions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-line last:border-b-0">
                  <td className="py-2 pr-4 text-navy">{row.name}</td>
                  <td className="py-2 pr-4 text-grey">{referentials.usageCount(row.usage)}</td>
                  <td className="py-2 pr-4">
                    <span
                      className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
                        row.isArchived ? "border border-line bg-surface text-grey" : "bg-orange text-navy"
                      }`}
                    >
                      {row.isArchived ? referentials.archived : referentials.active}
                    </span>
                  </td>
                  <td className="py-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={button}
                        disabled={pending !== null}
                        onClick={() =>
                          void send(
                            `/api/${segment}/${row.id}`,
                            "PATCH",
                            { isArchived: !row.isArchived },
                            row.isArchived ? referentials.restoredMessage(row.name) : referentials.archivedMessage(row.name),
                          )
                        }
                      >
                        {row.isArchived ? referentials.restore : referentials.archive}
                      </button>
                      {confirmingDelete === row.id ? (
                        <>
                          <button
                            type="button"
                            className={button}
                            disabled={pending !== null}
                            onClick={() =>
                              void send(
                                `/api/${segment}/${row.id}`,
                                "DELETE",
                                undefined,
                                referentials.removedMessage(row.name),
                              )
                            }
                          >
                            {referentials.confirm}
                          </button>
                          <button type="button" className={button} onClick={() => setConfirmingDelete(null)}>
                            {referentials.cancel}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className={button}
                          disabled={pending !== null || row.usage > 0}
                          title={row.usage > 0 ? referentials.inUse : undefined}
                          onClick={() => setConfirmingDelete(row.id)}
                        >
                          {referentials.remove}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
