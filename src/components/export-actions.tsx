import { FileSpreadsheet, FileText } from "lucide-react";
import { getI18n } from "@/lib/i18n/server";

type Props = {
  baseHref: string;
  query?: Record<string, string | undefined>;
  compact?: boolean;
};

function buildHref(
  baseHref: string,
  format: "xlsx" | "pdf",
  query?: Record<string, string | undefined>,
) {
  const params = new URLSearchParams();
  params.set("format", format);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== "") {
        params.set(key, value);
      }
    }
  }
  return `${baseHref}?${params.toString()}`;
}

/**
 * LIT-24 : boutons de téléchargement Excel / PDF reprenant les filtres actifs de la page.
 * Liens `<a download>` natifs : fonctionnent sans JavaScript et sur mobile.
 */
export async function ExportActions({ baseHref, query, compact = false }: Props) {
  const { messages } = await getI18n();
  const { exportsCopy } = messages;
  const buttonClass = compact
    ? "inline-flex h-11 items-center justify-center gap-1.5 rounded-md border border-line bg-white px-3 text-sm font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
    : "inline-flex h-11 items-center justify-center gap-1.5 rounded-md border border-line bg-white px-3.5 text-sm font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2";

  return (
    <div role="group" aria-label={exportsCopy.groupLabel} className="flex flex-wrap items-center gap-2">
      <a
        href={buildHref(baseHref, "xlsx", query)}
        download
        aria-label={exportsCopy.excel}
        className={buttonClass}
      >
        <FileSpreadsheet size={16} aria-hidden />
        {compact ? exportsCopy.excelShort : exportsCopy.excel}
      </a>
      <a
        href={buildHref(baseHref, "pdf", query)}
        download
        aria-label={exportsCopy.pdf}
        className={buttonClass}
      >
        <FileText size={16} aria-hidden />
        {compact ? exportsCopy.pdfShort : exportsCopy.pdf}
      </a>
    </div>
  );
}
