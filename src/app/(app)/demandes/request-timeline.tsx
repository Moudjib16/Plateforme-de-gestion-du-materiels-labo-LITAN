import { requestStatusLabels, requestTransitions as copy } from "@/lib/i18n/fr";
import type { RequestHistoryEntry } from "@/lib/services/requests";

const dateTimeFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "UTC",
});

type Props = { history: RequestHistoryEntry[]; actorNames: Record<string, string> };

/** LIT-19 : chaque changement d'étape est daté et nommé, lisible par le demandeur. */
export function RequestTimeline({ history, actorNames }: Props) {
  if (history.length === 0) return null;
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
