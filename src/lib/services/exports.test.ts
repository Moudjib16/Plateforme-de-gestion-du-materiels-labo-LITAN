import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  listCatalogueForExport,
  listComponents,
  listAllEquipmentHistory,
  listInterventions,
  categoryFindUnique,
  locationFindUnique,
} = vi.hoisted(() => ({
  listCatalogueForExport: vi.fn(),
  listComponents: vi.fn(),
  listAllEquipmentHistory: vi.fn(),
  listInterventions: vi.fn(),
  categoryFindUnique: vi.fn(),
  locationFindUnique: vi.fn(),
}));

vi.mock("@/lib/services/equipment", () => ({ listCatalogueForExport }));
vi.mock("@/lib/services/components", () => ({ listComponents }));
vi.mock("@/lib/services/equipment-history", () => ({ listAllEquipmentHistory }));
vi.mock("@/lib/services/maintenance-admin", () => ({ listInterventions }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    category: { findUnique: categoryFindUnique },
    location: { findUnique: locationFindUnique },
  },
}));

import {
  buildComponentsExportTable,
  buildEquipmentExportTable,
  buildEquipmentHistoryExportTable,
  buildInterventionsExportTable,
} from "./exports";

beforeEach(() => {
  vi.resetAllMocks();
});

describe("LIT-24 — construction des tableaux d'export", () => {
  it("reprend les filtres actifs du catalogue dans le sous-titre et les lignes", async () => {
    listCatalogueForExport.mockResolvedValueOnce([
      {
        id: "eq-1",
        reference: "OSC-001",
        designation: "Oscilloscope 100 MHz",
        status: "BROKEN",
        acquisitionDate: new Date("2026-01-15T00:00:00Z"),
        category: { name: "Mesure" },
        supplier: { name: "Tektronix" },
        location: { name: "Salle B2" },
        currentUser: null,
        assignedTeam: { name: "Équipe IA" },
      },
    ]);
    categoryFindUnique.mockResolvedValueOnce({ name: "Mesure" });

    const table = await buildEquipmentExportTable({
      search: "osc",
      status: "BROKEN",
      categoryId: "cat-1",
    });

    expect(listCatalogueForExport).toHaveBeenCalledWith({
      search: "osc",
      status: "BROKEN",
      categoryId: "cat-1",
    });
    expect(table.subtitle).toContain("Recherche = osc");
    expect(table.subtitle).toContain("État = En panne");
    expect(table.subtitle).toContain("Catégorie = Mesure");
    expect(table.rows).toEqual([
      [
        "OSC-001",
        "Oscilloscope 100 MHz",
        "Mesure",
        "Tektronix",
        "Salle B2",
        "En panne",
        "Équipe Équipe IA",
        "15/01/2026",
      ],
    ]);
  });

  it("filtre les composants en stock faible quand onlyLow vaut true", async () => {
    listComponents.mockResolvedValueOnce([
      {
        id: "c-1",
        name: "Résistance 10k",
        type: "Passif",
        quantity: 2,
        minThreshold: 5,
        isLowStock: true,
        location: { id: "l-1", name: "Armoire A" },
        movementCount: 3,
      },
      {
        id: "c-2",
        name: "LED rouge",
        type: "Opto",
        quantity: 50,
        minThreshold: 10,
        isLowStock: false,
        location: null,
        movementCount: 1,
      },
    ]);

    const table = await buildComponentsExportTable(true);
    expect(table.subtitle).toContain("stocks faibles");
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0]).toEqual([
      "Résistance 10k",
      "Passif",
      "2",
      "5",
      "Stock faible",
      "Armoire A",
      "3",
    ]);
  });

  it("exporte l'historique complet d'un matériel avec ses détails formatés", async () => {
    listAllEquipmentHistory.mockResolvedValueOnce({
      equipment: { id: "eq-1", reference: "OSC-001", designation: "Oscilloscope" },
      total: 1,
      items: [
        {
          id: "log-1",
          createdAt: "2026-12-20T09:30:00.000Z",
          action: "LOAN_RETURN",
          actor: { id: "u-1", fullName: "Admin LITAN" },
          target: { kind: "user", id: "u-2", name: "Karim" },
          details: { returnCondition: "GOOD" },
        },
      ],
    });

    const { reference, table } = await buildEquipmentHistoryExportTable("eq-1");
    expect(reference).toBe("OSC-001");
    expect(table.title).toContain("OSC-001");
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0][1]).toBe("Retour d'emprunt");
    expect(table.rows[0][2]).toBe("Admin LITAN");
    expect(table.rows[0][3]).toContain("Karim");
    expect(table.rows[0][3]).toContain("bon état");
  });

  it("exporte uniquement les pannes ouvertes ou toutes les interventions selon le filtre", async () => {
    listInterventions.mockResolvedValueOnce([
      {
        id: "int-1",
        type: "CORRECTIVE",
        status: "OPEN",
        date: new Date("2026-12-18T00:00:00Z"),
        closedAt: null,
        description: "Écran noir",
        technician: null,
        cost: null,
        result: null,
        equipmentId: "eq-1",
        equipment: { reference: "OSC-001", designation: "Oscilloscope" },
        reportedBy: { fullName: "Karim" },
      },
    ]);

    const table = await buildInterventionsExportTable(true);
    expect(listInterventions).toHaveBeenCalledWith("OPEN_BREAKDOWNS");
    expect(table.subtitle).toContain("pannes ouvertes");
    expect(table.rows).toEqual([
      [
        "OSC-001",
        "Oscilloscope",
        "Réparation (corrective)",
        "Ouverte",
        "18/12/2026",
        "—",
        "—",
        "—",
        "Écran noir",
      ],
    ]);
  });
});
