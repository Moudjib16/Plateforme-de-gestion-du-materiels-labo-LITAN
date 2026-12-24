import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { exportsCopy } from "@/lib/i18n/fr";
import type { ExportFormat } from "@/lib/validation/export";

export type ExportColumn = {
  header: string;
  /** Poids relatif de largeur (utilisé pour le PDF et comme largeur minimale Excel). */
  width?: number;
};

export type ExportTable = {
  title: string;
  subtitle?: string;
  sheetName: string;
  columns: ExportColumn[];
  rows: string[][];
  emptyMessage: string;
};

// Palette LITAN (CLAUDE.md) : navy #243043, orange #FD6D01, gris #565D66.
const NAVY_HEX = "FF243043";
const GREY_HEX = "FF565D66";
const SURFACE_HEX = "FFF6F7F9";
const LINE_HEX = "FFDCE1E7";
const WHITE_HEX = "FFFFFFFF";

const NAVY_RGB = rgb(36 / 255, 48 / 255, 67 / 255);
const ORANGE_RGB = rgb(253 / 255, 109 / 255, 1 / 255);
const GREY_RGB = rgb(86 / 255, 93 / 255, 102 / 255);
const SURFACE_RGB = rgb(246 / 255, 247 / 255, 249 / 255);
const LINE_RGB = rgb(220 / 255, 225 / 255, 231 / 255);
const WHITE_RGB = rgb(1, 1, 1);

const generatedFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "short",
  timeStyle: "short",
});

function formatGeneratedAt(now = new Date()): string {
  return exportsCopy.generatedAt(generatedFormat.format(now));
}

function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[\\/*?:[\]]/g, " ").trim();
  return (cleaned || "Export").slice(0, 31);
}

/**
 * Les polices standard PDF (WinAnsi / cp1252) couvrent les accents français mais pas
 * les espaces insécables fines (`\u202f` produites par `Intl.DateTimeFormat("fr-FR")`)
 * ni les caractères hors cp1252. On normalise avant d'écrire pour ne jamais planter.
 */
const WIN_ANSI_EXTRA = new Set([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152,
  0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a,
  0x0153, 0x017e, 0x0178,
]);

export function toWinAnsi(text: string): string {
  const normalized = text
    .replace(/[\u202f\u00a0]/g, " ")
    .replace(/[\r\n\t]+/g, " ");
  let out = "";
  for (const ch of normalized) {
    const code = ch.codePointAt(0) ?? 0x20;
    if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRA.has(code)) {
      out += ch;
    } else {
      out += "?";
    }
  }
  return out;
}

/** Génère un classeur Excel (.xlsx) mis en forme aux couleurs LITAN. */
export async function buildXlsx(table: ExportTable, now = new Date()): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "LITAN";
  workbook.created = now;

  const sheet = workbook.addWorksheet(sanitizeSheetName(table.sheetName));
  const colCount = Math.max(1, table.columns.length);

  // Titre et métadonnées
  const titleRow = sheet.addRow([table.title]);
  titleRow.font = { name: "Calibri", size: 14, bold: true, color: { argb: NAVY_HEX } };
  if (colCount > 1) sheet.mergeCells(1, 1, 1, colCount);

  const metaParts = [table.subtitle, formatGeneratedAt(now)].filter(Boolean);
  const metaRow = sheet.addRow([metaParts.join(" · ")]);
  metaRow.font = { name: "Calibri", size: 10, italic: true, color: { argb: GREY_HEX } };
  if (colCount > 1) sheet.mergeCells(2, 1, 2, colCount);

  sheet.addRow([]);

  // En-tête du tableau
  const headerRow = sheet.addRow(table.columns.map((c) => c.header));
  headerRow.height = 22;
  headerRow.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: WHITE_HEX } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY_HEX } };
    cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    cell.border = {
      top: { style: "thin", color: { argb: NAVY_HEX } },
      bottom: { style: "thin", color: { argb: NAVY_HEX } },
      left: { style: "thin", color: { argb: LINE_HEX } },
      right: { style: "thin", color: { argb: LINE_HEX } },
    };
  });

  if (table.rows.length === 0) {
    const emptyRow = sheet.addRow([table.emptyMessage]);
    emptyRow.font = { name: "Calibri", size: 10, italic: true, color: { argb: GREY_HEX } };
    if (colCount > 1) sheet.mergeCells(5, 1, 5, colCount);
  } else {
    table.rows.forEach((values, index) => {
      const row = sheet.addRow(values);
      const isEven = index % 2 === 1;
      row.eachCell({ includeEmpty: true }, (cell) => {
        cell.font = { name: "Calibri", size: 10, color: { argb: NAVY_HEX } };
        if (isEven) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: SURFACE_HEX } };
        }
        cell.alignment = { vertical: "top", horizontal: "left", wrapText: true };
        cell.border = {
          top: { style: "thin", color: { argb: LINE_HEX } },
          bottom: { style: "thin", color: { argb: LINE_HEX } },
          left: { style: "thin", color: { argb: LINE_HEX } },
          right: { style: "thin", color: { argb: LINE_HEX } },
        };
      });
    });
  }

  // Largeurs automatiques bornées
  table.columns.forEach((col, i) => {
    const maxData = table.rows.reduce((max, row) => Math.max(max, (row[i] ?? "").length), 0);
    const desired = Math.max(col.width ?? 14, col.header.length + 3, Math.min(maxData + 3, 45));
    sheet.getColumn(i + 1).width = Math.min(Math.max(desired, 10), 48);
  });

  sheet.views = [{ state: "frozen", ySplit: 4 }];

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const safe = toWinAnsi(text);
  if (!safe) return [""];
  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  const pushLongWord = (word: string) => {
    let chunk = "";
    for (const ch of word) {
      if (font.widthOfTextAtSize(chunk + ch, fontSize) > maxWidth && chunk.length > 0) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk += ch;
      }
    }
    if (chunk) current = chunk;
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = "";
      }
      if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
        current = word;
      } else {
        pushLongWord(word);
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

/** Génère un document PDF A4 paysage aux couleurs LITAN. */
export async function buildPdf(table: ExportTable, now = new Date()): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(toWinAnsi(table.title));
  doc.setCreator("LITAN");
  doc.setCreationDate(now);

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 841.89; // A4 paysage
  const pageHeight = 595.28;
  const marginX = 36;
  const marginTop = 36;
  const marginBottom = 40;
  const contentWidth = pageWidth - marginX * 2;

  const weights = table.columns.map((c) => c.width ?? 16);
  const totalWeight = weights.reduce((sum, w) => sum + w, 0) || 1;
  const colWidths = weights.map((w) => (w / totalWeight) * contentWidth);

  const headerFontSize = 9;
  const bodyFontSize = 8.5;
  const lineHeight = 11.5;
  const cellPadX = 5;
  const cellPadY = 5;

  const metaLine = toWinAnsi([table.subtitle, formatGeneratedAt(now)].filter(Boolean).join(" · "));

  const drawTableHeader = (page: ReturnType<PDFDocument["addPage"]>, topY: number) => {
    const headerHeight = 22;
    page.drawRectangle({
      x: marginX,
      y: topY - headerHeight,
      width: contentWidth,
      height: headerHeight,
      color: NAVY_RGB,
    });
    let x = marginX;
    table.columns.forEach((col, i) => {
      const label = wrapText(col.header, bold, headerFontSize, colWidths[i] - cellPadX * 2)[0] ?? "";
      page.drawText(label, {
        x: x + cellPadX,
        y: topY - 14,
        size: headerFontSize,
        font: bold,
        color: WHITE_RGB,
      });
      x += colWidths[i];
    });
    return topY - headerHeight;
  };

  const addPageWithHeader = (isFirst: boolean) => {
    const page = doc.addPage([pageWidth, pageHeight]);
    let y = pageHeight - marginTop;

    if (isFirst) {
      page.drawRectangle({ x: marginX, y: y - 10, width: 3, height: 11, color: ORANGE_RGB });
      page.drawText("LITAN · ESTIN", {
        x: marginX + 8,
        y: y - 9,
        size: 8.5,
        font: bold,
        color: NAVY_RGB,
      });
      y -= 24;
      page.drawText(toWinAnsi(table.title), {
        x: marginX,
        y,
        size: 16,
        font: bold,
        color: NAVY_RGB,
      });
      y -= 15;
      if (metaLine) {
        page.drawText(metaLine, {
          x: marginX,
          y,
          size: 9,
          font: regular,
          color: GREY_RGB,
        });
        y -= 16;
      } else {
        y -= 8;
      }
    } else {
      page.drawText(toWinAnsi(table.title), {
        x: marginX,
        y: y - 10,
        size: 10,
        font: bold,
        color: NAVY_RGB,
      });
      y -= 20;
    }

    y = drawTableHeader(page, y);
    return { page, y };
  };

  let { page, y } = addPageWithHeader(true);

  if (table.rows.length === 0) {
    page.drawText(toWinAnsi(table.emptyMessage), {
      x: marginX + cellPadX,
      y: y - 18,
      size: 9.5,
      font: regular,
      color: GREY_RGB,
    });
  } else {
    table.rows.forEach((values, rowIndex) => {
      const wrappedCells = table.columns.map((_, i) =>
        wrapText(values[i] ?? "", regular, bodyFontSize, Math.max(20, colWidths[i] - cellPadX * 2)),
      );
      const maxLines = Math.max(1, ...wrappedCells.map((lines) => lines.length));
      const rowHeight = maxLines * lineHeight + cellPadY * 2;

      if (y - rowHeight < marginBottom) {
        ({ page, y } = addPageWithHeader(false));
      }

      if (rowIndex % 2 === 1) {
        page.drawRectangle({
          x: marginX,
          y: y - rowHeight,
          width: contentWidth,
          height: rowHeight,
          color: SURFACE_RGB,
        });
      }

      let x = marginX;
      wrappedCells.forEach((lines, colIndex) => {
        lines.forEach((line, lineIndex) => {
          page.drawText(line, {
            x: x + cellPadX,
            y: y - cellPadY - bodyFontSize - lineIndex * lineHeight,
            size: bodyFontSize,
            font: regular,
            color: NAVY_RGB,
          });
        });
        x += colWidths[colIndex];
      });

      page.drawLine({
        start: { x: marginX, y: y - rowHeight },
        end: { x: marginX + contentWidth, y: y - rowHeight },
        thickness: 0.5,
        color: LINE_RGB,
      });

      y -= rowHeight;
    });
  }

  // Pied de page numéroté sur chaque page
  const pages = doc.getPages();
  pages.forEach((p, idx) => {
    const footer = toWinAnsi(exportsCopy.page(idx + 1, pages.length));
    const width = regular.widthOfTextAtSize(footer, 8);
    p.drawText(footer, {
      x: pageWidth - marginX - width,
      y: 18,
      size: 8,
      font: regular,
      color: GREY_RGB,
    });
  });

  return doc.save();
}

const MIME_TYPES: Record<ExportFormat, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
};

function sanitizeFilename(base: string): string {
  return (
    base
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "export"
  );
}

/** Construit la réponse HTTP de téléchargement (.xlsx ou .pdf). */
export async function exportResponse(
  table: ExportTable,
  format: ExportFormat,
  filenameBase: string,
): Promise<Response> {
  const bytes = format === "pdf" ? await buildPdf(table) : await buildXlsx(table);
  const filename = `${sanitizeFilename(filenameBase)}.${format}`;
  return new Response(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": MIME_TYPES[format],
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
