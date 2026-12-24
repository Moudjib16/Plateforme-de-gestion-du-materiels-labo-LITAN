import { intlLocales } from "@/lib/i18n/config";
import { getI18n } from "@/lib/i18n/server";
import type { RequestHistoryEntry } from "@/lib/services/requests";

type Props = { history: RequestHistoryEntry[]; actorNames: Record<string, string> };

/** LIT-19 : chaque changement d'étape est daté et nommé, lisible par le demandeur. */
export async function RequestTimeline({ history, actorNames }: Props) {
  if (history.length === 0) return null;
  const { locale, messages } = await getI18n();
  const { requestStatusLabels, requestTransitions: copy } = messages;
  const dateTimeFormat = new Intl.DateTimeFormat(intlLocales[locale], {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "UTC",
  });
  return (
    <ol
      aria-label={copy.timeline}
      className="mt-2 space-y-1 border-l-2 border-line pl-3 text-xs text-grey"
    >
      {history.map((entry, index) => {
        const actor = actorNames[entry.byId];
        return (
          <li key={`${entry.at}-${entry.status}-${index}`}>
            <span className="font-medium text-navy">{requestStatusLabels[entry.status]}</span>
            {" · "}
            <time dateTime={entry.at}>{dateTimeFormat.format(new Date(entry.at))}</time>
            {actor ? (
              <>
                {" · "}
                {copy.by(actor)}
              </>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
