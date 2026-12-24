import ExcelJS from "exceljs";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  buildPdf,
  buildXlsx,
  exportResponse,
  toWinAnsi,
  type ExportTable,
} from "./formatters";

const sampleTable: ExportTable = {
  title: "Inventaire du matériel — LITAN",
  subtitle: "Filtres actifs : État = En panne · Recherche = oscillo",
  sheetName: "Matériel / Labo [1]",
  emptyMessage: "Aucun matériel.",
  columns: [
    { header: "Référence", width: 14 },
    { header: "Désignation", width: 26 },
    { header: "État", width: 14 },
  ],
  rows: [
    ["OSC-001", "Oscilloscope numérique 100 MHz", "En panne"],
    ["GEN-002", "Générateur d'impulsions — cœur", "Disponible"],
  ],
};

describe("LIT-24 — formateurs d'export Excel et PDF", () => {
  it("produit un classeur .xlsx lisible contenant titre, filtres, en-têtes et lignes", async () => {
    const bytes = await buildXlsx(sampleTable, new Date("2026-12-24T10:00:00Z"));
    expect(bytes.byteLength).toBeGreaterThan(100);
    // Signature ZIP PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    expect(sheet).toBeDefined();
    expect(sheet.name).not.toMatch(/[\\/*?:[\]]/);
    expect(sheet.getRow(1).getCell(1).value).toBe(sampleTable.title);
    expect(String(sheet.getRow(2).getCell(1).value)).toContain("Filtres actifs");
    expect(sheet.getRow(4).values).toEqual([undefined, "Référence", "Désignation", "État"]);
    expect(sheet.getRow(5).values).toEqual([
      undefined,
      "OSC-001",
      "Oscilloscope numérique 100 MHz",
      "En panne",
    ]);
    expect(sheet.getRow(6).values).toEqual([
      undefined,
      "GEN-002",
      "Générateur d'impulsions — cœur",
      "Disponible",
    ]);
  });

  it("affiche le message d'état vide dans un export Excel sans lignes", async () => {
    const bytes = await buildXlsx({ ...sampleTable, rows: [] });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer);
    expect(workbook.worksheets[0].getRow(5).getCell(1).value).toBe(sampleTable.emptyMessage);
  });

  it("produit un PDF valide et pagine automatiquement les grands tableaux", async () => {
    const manyRows = Array.from({ length: 45 }, (_, i) => [
      `REF-${String(i + 1).padStart(3, "0")}`,
      `Matériel de mesure #${i + 1} avec texte long pour vérifier le retour à la ligne`,
      "Disponible",
    ]);
    const bytes = await buildPdf({ ...sampleTable, rows: manyRows }, new Date("2026-12-24T10:00:00Z"));
    expect(Buffer.from(bytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");

    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBeGreaterThan(1);
  });

  it("gère les caractères hors WinAnsi et les espaces insécables sans planter", async () => {
    expect(toWinAnsi("1\u202f250,00\u00a0DA — cœur €")).toBe("1 250,00 DA — cœur €");
    expect(toWinAnsi("Note 🧪 test")).toBe("Note ? test");

    const bytes = await buildPdf({
      ...sampleTable,
      rows: [["REF-1", "1\u202f250,00\u00a0DA · test 🧪", "En panne"]],
    });
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
  });

  it("construit les en-têtes HTTP de téléchargement pour xlsx et pdf", async () => {
    const xlsxRes = await exportResponse(sampleTable, "xlsx", "LITAN Inventaire Équipement");
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers.get("Content-Type")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(xlsxRes.headers.get("Content-Disposition")).toBe(
      'attachment; filename="litan-inventaire-equipement.xlsx"',
    );
    expect(xlsxRes.headers.get("Cache-Control")).toBe("no-store");
    expect(xlsxRes.headers.get("X-Content-Type-Options")).toBe("nosniff");

    const pdfRes = await exportResponse(sampleTable, "pdf", "litan-historique-OSC_001");
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get("Content-Type")).toBe("application/pdf");
    expect(pdfRes.headers.get("Content-Disposition")).toBe(
      'attachment; filename="litan-historique-osc_001.pdf"',
    );
  });
});
