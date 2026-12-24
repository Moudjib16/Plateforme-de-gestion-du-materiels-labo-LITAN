"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMessages } from "@/lib/i18n/client";
import { MOVEMENT_REASONS } from "@/lib/validation/component";

export type ComponentRow = {
  id: string;
  name: string;
  type: string;
  quantity: number;
  minThreshold: number;
  location: { id: string; name: string } | null;
  movementCount: number;
  isLowStock: boolean;
};

export type LocationOption = { id: string; name: string };

const button =
  "inline-flex h-11 items-center rounded-md border border-line px-3 text-sm font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy disabled:cursor-not-allowed disabled:opacity-60";
const primary =
  "inline-flex h-11 items-center rounded-md bg-orange px-4 text-base font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy";
const input =
  "mt-1 h-11 w-full rounded-md border border-grey bg-white px-3 text-base text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy";

type Props = { rows: ComponentRow[]; locations: LocationOption[]; canWrite: boolean };

/** LIT-08 : liste et mouvements. LIT-09 : emprunt et retour sont des mouvements motivés. */
export function ComponentManager({ rows, locations, canWrite }: Props) {
  const router = useRouter();
  const { components: t } = useMessages();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: string; type: "IN" | "OUT" } | null>(null);
  const [thresholdFor, setThresholdFor] = useState<string | null>(null);

  async function send(key: string, path: string, method: string, body: unknown, success?: string) {
    setPending(key);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.status === 401) {
        setError(t.sessionExpired);
        return;
      }
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: { code?: string; message?: string; details?: { message: string }[] } }
          | null;
        setError(
          payload?.error?.code === "INSUFFICIENT_STOCK"
            ? t.insufficient(Number(payload?.error?.details?.[0]?.message.match(/\d+/)?.[0] ?? rows.find((r) => path.includes(r.id))?.quantity ?? 0))
            : (payload?.error?.details?.[0]?.message ?? payload?.error?.message ?? t.unknown),
        );
        return;
      }
      setMessage(success ?? null);
      setOpen(null);
      router.refresh();
    } catch {
      setError(t.network);
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {error ? (
        <p role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-3 text-navy">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="text-navy">
          {message}
        </p>
      ) : null}

      {canWrite ? (
        <section className="rounded-xl border border-line bg-white p-5">
          <h2 className="text-lg font-semibold text-navy">{t.newTitle}</h2>
          <form
            className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const body = {
                name: String(data.get("name") ?? ""),
                type: String(data.get("type") ?? ""),
                quantity: Number(data.get("quantity") ?? 0),
                minThreshold: Number(data.get("minThreshold") ?? 0),
                locationId: String(data.get("locationId") ?? ""),
              };
              void send("create", "/api/components", "POST", body, t.created(body.name));
            }}
          >
            <div>
              <label htmlFor="component-name" className="block text-sm font-medium text-navy">{t.name} *</label>
              <input id="component-name" name="name" required maxLength={120} className={input} />
            </div>
            <div>
              <label htmlFor="component-type" className="block text-sm font-medium text-navy">{t.type} *</label>
              <input id="component-type" name="type" required maxLength={60} className={input} />
            </div>
            <div>
              <label htmlFor="component-quantity" className="block text-sm font-medium text-navy">{t.quantity}</label>
              <input id="component-quantity" name="quantity" type="number" min={0} defaultValue={0} className={input} />
            </div>
            <div>
              <label htmlFor="component-threshold" className="block text-sm font-medium text-navy">{t.minThreshold}</label>
              <input id="component-threshold" name="minThreshold" type="number" min={0} defaultValue={0} className={input} />
            </div>
            <div>
              <label htmlFor="component-location" className="block text-sm font-medium text-navy">{t.location}</label>
              <select id="component-location" name="locationId" defaultValue="" className={input}>
                <option value="">{t.noLocation}</option>
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>{location.name}</option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <button type="submit" disabled={pending !== null} className={primary}>
                {pending === "create" ? t.creating : t.create}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="rounded-xl border border-line bg-white p-5">
        {rows.length === 0 ? (
          <p className="text-grey">{t.empty}</p>
        ) : (
          <div className="-mx-1 overflow-x-auto px-1">
            <table className="table-stack w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-grey">
                  <th scope="col" className="py-2 pr-4 font-medium">{t.name}</th>
                  <th scope="col" className="hidden py-2 pr-4 font-medium md:table-cell">{t.type}</th>
                  <th scope="col" className="py-2 pr-4 font-medium">{t.stock}</th>
                  <th scope="col" className="hidden py-2 pr-4 font-medium lg:table-cell">{t.location}</th>
                  <th scope="col" className="hidden py-2 pr-4 font-medium lg:table-cell">{t.movements}</th>
                  {canWrite ? <th scope="col" className="py-2 font-medium">{t.actions}</th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-line align-top last:border-b-0">
                    <td className="py-2 pr-4 text-navy">{row.name}</td>
                    <td className="hidden py-2 pr-4 text-grey md:table-cell">{row.type}</td>
                    <td className="py-2 pr-4">
                      <span className="text-grey sm:hidden">{t.stock} : </span>
                      <span className="text-navy">{row.quantity}</span>
                      {row.isLowStock ? (
                        <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-orange px-2 py-0.5 text-xs font-medium text-navy">
                          {t.lowStock}
                        </span>
                      ) : null}
                    </td>
                    <td className="hidden py-2 pr-4 text-grey lg:table-cell">{row.location?.name ?? t.none}</td>
                    <td className="hidden py-2 pr-4 text-grey lg:table-cell">{t.movementCount(row.movementCount)}</td>
                    {canWrite ? (
                      <td className="py-2">
                        {open?.id === row.id ? (
                          <form
                            className="flex flex-wrap items-end gap-2"
                            onSubmit={(event) => {
                              event.preventDefault();
                              const data = new FormData(event.currentTarget);
                              const quantity = Number(data.get("quantity") ?? 0);
                              void send(
                                `${row.id}-move`,
                                `/api/components/${row.id}/movements`,
                                "POST",
                                { type: open.type, quantity, reason: String(data.get("reason") ?? "ADJUSTMENT") },
                                t.moved(row.name, quantity, open.type === "IN"),
                              );
                            }}
                          >
                            <div>
                              <label htmlFor={`${row.id}-quantity`} className="block text-xs text-grey">{t.quantity}</label>
                              <input
                                id={`${row.id}-quantity`}
                                name="quantity"
                                type="number"
                                min={1}
                                defaultValue={1}
                                className="mt-1 h-11 w-20 rounded-md border border-grey px-2 text-base text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
                              />
                            </div>
                            <div>
                              <label htmlFor={`${row.id}-reason`} className="block text-xs text-grey">{t.reason}</label>
                              <select
                                id={`${row.id}-reason`}
                                name="reason"
                                defaultValue={open.type === "IN" ? "RETURN" : "LOAN"}
                                className="mt-1 h-11 rounded-md border border-grey px-2 text-base text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
                              >
                                {MOVEMENT_REASONS.map((reason) => (
                                  <option key={reason} value={reason}>{t.reasonLabels[reason]}</option>
                                ))}
                              </select>
                            </div>
                            <button type="submit" disabled={pending !== null} className={button}>
                              {pending === `${row.id}-move` ? t.saving : open.type === "IN" ? t.submitIn : t.submitOut}
                            </button>
                            <button type="button" className={button} onClick={() => setOpen(null)}>{t.cancel}</button>
                          </form>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            <button type="button" className={button} onClick={() => setOpen({ id: row.id, type: "IN" })}>{t.entry}</button>
                            <button type="button" className={button} onClick={() => setOpen({ id: row.id, type: "OUT" })}>{t.exit}</button>
                            <button
                              type="button"
                              className={button}
                              onClick={() => setThresholdFor(thresholdFor === row.id ? null : row.id)}
                            >
                              {t.editThreshold}
                            </button>
                          </div>
                        )}
                        {thresholdFor === row.id ? (
                          <form
                            className="mt-2 flex flex-wrap items-end gap-2"
                            onSubmit={(event) => {
                              event.preventDefault();
                              const value = Number(new FormData(event.currentTarget).get("minThreshold") ?? 0);
                              void send(
                                `${row.id}-threshold`,
                                `/api/components/${row.id}`,
                                "PATCH",
                                { minThreshold: value },
                                t.thresholdSaved(row.name, value),
                              );
                              setThresholdFor(null);
                            }}
                          >
                            <div>
                              <label htmlFor={`${row.id}-threshold`} className="block text-xs text-grey">
                                {t.thresholdFor(row.name)}
                              </label>
                              <input
                                id={`${row.id}-threshold`}
                                name="minThreshold"
                                type="number"
                                min={0}
                                defaultValue={row.minThreshold}
                                className="mt-1 h-11 w-20 rounded-md border border-grey px-2 text-base text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
                              />
                            </div>
                            <button type="submit" disabled={pending !== null} className={button}>
                              {pending === `${row.id}-threshold` ? t.saving : t.save}
                            </button>
                            <button type="button" className={button} onClick={() => setThresholdFor(null)}>
                              {t.cancel}
                            </button>
                          </form>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
