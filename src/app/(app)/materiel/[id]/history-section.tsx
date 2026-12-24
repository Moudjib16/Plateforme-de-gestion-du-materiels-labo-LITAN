import Link from "next/link";
import type { EquipmentStatus } from "@prisma/client";
import { ExportActions } from "@/components/export-actions";
import { intlLocales } from "@/lib/i18n/config";
import { getI18n } from "@/lib/i18n/server";
import type { Messages } from "@/lib/i18n/fr";
import type { EquipmentHistoryEntry } from "@/lib/services/equipment-history";

type Props = {
  equipmentId: string;
  items: EquipmentHistoryEntry[];
  total: number;
  page: number;
  pageSize: number;
  canExport?: boolean;
};

function formatDay(value: unknown, dayFormat: Intl.DateTimeFormat): string | null {
  if (typeof value !== "string") return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : dayFormat.format(parsed);
}

function buildDetailText(
  entry: EquipmentHistoryEntry,
  messages: Messages,
  dayFormat: Intl.DateTimeFormat,
): string | null {
  const { equipmentFields, equipmentHistory, equipmentStatusLabels } = messages;
  const details = entry.details;
  const parts: string[] = [];

  if (entry.target) {
    if (entry.action === "EQUIPMENT_UNASSIGN") {
      parts.push(
        entry.target.kind === "team"
          ? equipmentHistory.fromTeam(entry.target.name)
          : equipmentHistory.fromUser(entry.target.name),
      );
    } else {
      parts.push(
        entry.target.kind === "team"
          ? equipmentHistory.forTeam(entry.target.name)
          : equipmentHistory.forUser(entry.target.name),
      );
    }
  }

  if (details) {
    const start = formatDay(details.startDate, dayFormat);
    const end = formatDay(details.endDate, dayFormat);
    if (start && end) {
      parts.push(equipmentHistory.period(start, end));
    }

    if (details.returnCondition === "GOOD") {
      parts.push(equipmentHistory.returnedGood);
    } else if (details.returnCondition === "BROKEN") {
      parts.push(equipmentHistory.returnedBroken);
    }

    if (typeof details.reason === "string" && details.reason.length > 0) {
      parts.push(equipmentHistory.reason(details.reason));
    }

    if (Array.isArray(details.fields) && details.fields.length > 0) {
      const labels = details.fields
        .map((field) =>
          typeof field === "string" && field in equipmentFields
            ? equipmentFields[field as keyof typeof equipmentFields]
            : String(field),
        )
        .join(", ");
      parts.push(equipmentHistory.updatedFields(labels));
    }

    if (
      typeof details.restoredStatus === "string" &&
      details.restoredStatus in equipmentStatusLabels
    ) {
      parts.push(
        equipmentHistory.restoredTo(
          equipmentStatusLabels[details.restoredStatus as EquipmentStatus],
        ),
      );
    }
  }

  return parts.length > 0 ? parts.join(" · ") : null;
}

/** LIT-13 : historique en lecture seule d'un matériel (aucune action de modification). */
export async function HistorySection({
  equipmentId,
  items,
  total,
  page,
  pageSize,
  canExport = false,
}: Props) {
  const { locale, messages } = await getI18n();
  const { equipmentHistory } = messages;
  const dateTimeFormat = new Intl.DateTimeFormat(intlLocales[locale], {
    dateStyle: "short",
    timeStyle: "short",
  });
  const dayFormat = new Intl.DateTimeFormat(intlLocales[locale], { timeZone: "UTC" });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const pageHref = (targetPage: number) =>
    `/materiel/${equipmentId}?historyPage=${targetPage}#historique`;

  return (
    <section
      id="historique"
      aria-labelledby="history-heading"
      className="mt-6 rounded-xl border border-line bg-white p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium uppercase tracking-wide text-grey">
            {equipmentHistory.eyebrow}
          </p>
          <h2 id="history-heading" className="mt-1 text-lg font-semibold text-navy">
            {equipmentHistory.title}
          </h2>
          <p className="mt-1 text-sm text-grey">{equipmentHistory.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-grey">
            {equipmentHistory.count(total)}
          </span>
          {canExport ? (
            <ExportActions baseHref={`/api/equipment/${equipmentId}/history/export`} compact />
          ) : null}
        </div>
      </div>

      {items.length === 0 ? (
        <p className="mt-4 text-sm text-grey">{equipmentHistory.empty}</p>
      ) : (
        <div className="mt-4">
          <div className="hidden border-b border-line pb-2 text-xs font-medium text-grey sm:grid sm:grid-cols-[9.5rem_1fr_10rem] sm:gap-4">
            <span>{equipmentHistory.dateCol}</span>
            <span>{equipmentHistory.actionCol}</span>
            <span>{equipmentHistory.personCol}</span>
          </div>
          <ol className="divide-y divide-line">
            {items.map((entry) => {
              const label =
                equipmentHistory.actions[entry.action] ?? equipmentHistory.fallbackAction;
              const detailText = buildDetailText(entry, messages, dayFormat);
              const actorName = entry.actor?.fullName ?? equipmentHistory.systemActor;

              return (
                <li
                  key={entry.id}
                  className="grid gap-1 py-3 sm:grid-cols-[9.5rem_1fr_10rem] sm:items-baseline sm:gap-4"
                >
                  <time dateTime={entry.createdAt} className="font-mono text-xs text-grey">
                    {dateTimeFormat.format(new Date(entry.createdAt))}
                  </time>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-navy">{label}</p>
                    {detailText ? <p className="mt-0.5 text-xs text-grey">{detailText}</p> : null}
                  </div>
                  <p className="text-sm text-navy">{actorName}</p>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {pages > 1 ? (
        <nav
          aria-label={equipmentHistory.pagination}
          className="mt-4 flex items-center justify-between border-t border-line pt-4 text-sm"
        >
          <span className="text-grey">{equipmentHistory.page(page, pages)}</span>
          <div className="flex gap-2">
            {page > 1 ? (
              <Link
                href={pageHref(page - 1)}
                className="inline-flex h-11 items-center rounded-md border border-line bg-white px-4 font-medium text-navy hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
              >
                {equipmentHistory.previous}
              </Link>
            ) : null}
            {page < pages ? (
              <Link
                href={pageHref(page + 1)}
                className="inline-flex h-11 items-center rounded-md border border-line bg-white px-4 font-medium text-navy hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
              >
                {equipmentHistory.next}
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}
    </section>
  );
}
