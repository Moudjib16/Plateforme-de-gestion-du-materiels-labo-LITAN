import { z } from "zod";

/** LIT-24 : formats d'export supportés. */
export const exportFormatSchema = z.enum(["xlsx", "pdf"]);

export type ExportFormat = z.infer<typeof exportFormatSchema>;

/** Extrait et valide `?format=xlsx|pdf` (défaut : `xlsx`). */
export function parseExportFormat(searchParams: URLSearchParams): ExportFormat {
  const raw = searchParams.get("format");
  if (raw === null || raw === "") return "xlsx";
  return exportFormatSchema.parse(raw);
}
