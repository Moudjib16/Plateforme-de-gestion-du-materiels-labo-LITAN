import type { EquipmentStatus } from "@prisma/client";
import type { ExportTable } from "@/lib/exports/formatters";
import {
  components as componentsCopy,
  equipmentDetail,
  equipmentFields,
  equipmentHistory,
  equipmentStatusLabels,
  exportsCopy,
  maintenanceAdmin,
} from "@/lib/i18n/fr";
import { prisma } from "@/lib/prisma";
import { listComponents } from "@/lib/services/components";
import { listCatalogueForExport } from "@/lib/services/equipment";
import {
  listAllEquipmentHistory,
  type EquipmentHistoryEntry,
} from "@/lib/services/equipment-history";
import { listInterventions } from "@/lib/services/maintenance-admin";
import type { EquipmentFilters } from "@/lib/validation/equipment";

const dayFormat = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC" });
const dateTimeFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "short",
  timeStyle: "short",
});

function formatDay(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : dayFormat.format(parsed);
}

function formatCost(value: unknown): string {
  if (value === null || value === undefined) return "—";
  return `${Number(value).toLocaleString("fr-FR", { minimumFractionDigits: 2 })} DA`;
}

/** Formate les détails lisibles d'une entrée d'historique (partagé avec l'export LIT-24). */
export function formatHistoryDetails(entry: EquipmentHistoryEntry): string {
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
    const start = typeof details.startDate === "string" ? formatDay(details.startDate) : null;
    const end = typeof details.endDate === "string" ? formatDay(details.endDate) : null;
    if (start && start !== "—" && end && end !== "—") {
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

  return parts.length > 0 ? parts.join(" · ") : "—";
}

async function summarizeEquipmentFilters(filters: EquipmentFilters): Promise<string> {
  const parts: string[] = [];
  if (filters.search) parts.push(exportsCopy.filterSearch(filters.search));
  if (filters.status) parts.push(exportsCopy.filterStatus(equipmentStatusLabels[filters.status]));
  if (filters.available) parts.push(exportsCopy.filterAvailable);

  const [category, location] = await Promise.all([
    filters.categoryId
      ? prisma.category.findUnique({ where: { id: filters.categoryId }, select: { name: true } })
      : Promise.resolve(null),
    filters.locationId
      ? prisma.location.findUnique({ where: { id: filters.locationId }, select: { name: true } })
      : Promise.resolve(null),
  ]);
  if (category) parts.push(exportsCopy.filterCategory(category.name));
  if (location) parts.push(exportsCopy.filterLocation(location.name));

  return parts.length > 0 ? exportsCopy.equipmentFiltered(parts.join(" · ")) : exportsCopy.equipmentAll;
}

/** LIT-24 : inventaire du matériel reprenant exactement les filtres actifs du catalogue. */
export async function buildEquipmentExportTable(filters: EquipmentFilters = {}): Promise<ExportTable> {
  const [items, subtitle] = await Promise.all([
    listCatalogueForExport(filters),
    summarizeEquipmentFilters(filters),
  ]);

  return {
    title: exportsCopy.equipmentTitle,
    subtitle,
    sheetName: exportsCopy.equipmentSheet,
    emptyMessage: exportsCopy.equipmentEmpty,
    columns: [
      { header: equipmentFields.reference, width: 14 },
      { header: equipmentFields.designation, width: 26 },
      { header: equipmentFields.categoryId, width: 16 },
      { header: equipmentFields.supplierId, width: 16 },
      { header: equipmentFields.locationId, width: 16 },
      { header: equipmentFields.status, width: 14 },
      { header: equipmentFields.currentUserId, width: 18 },
      { header: equipmentFields.acquisitionDate, width: 14 },
    ],
    rows: items.map((item) => {
      const holder =
        item.currentUser?.fullName ??
        (item.assignedTeam ? equipmentDetail.teamHolder(item.assignedTeam.name) : "—");
      return [
        item.reference,
        item.designation,
        item.category.name,
        item.supplier?.name ?? "—",
        item.location?.name ?? "—",
        equipmentStatusLabels[item.status],
        holder,
        formatDay(item.acquisitionDate),
      ];
    }),
  };
}

/** LIT-24 : inventaire des composants (complet ou filtré « stocks faibles »). */
export async function buildComponentsExportTable(onlyLow: boolean): Promise<ExportTable> {
  const all = await listComponents();
  const rows = onlyLow ? all.filter((row) => row.isLowStock) : all;

  return {
    title: exportsCopy.componentsTitle,
    subtitle: onlyLow ? exportsCopy.componentsLowOnly : exportsCopy.componentsAll,
    sheetName: exportsCopy.componentsSheet,
    emptyMessage: exportsCopy.componentsEmpty,
    columns: [
      { header: componentsCopy.name, width: 24 },
      { header: componentsCopy.type, width: 16 },
      { header: componentsCopy.quantity, width: 10 },
      { header: componentsCopy.minThreshold, width: 12 },
      { header: exportsCopy.colAlert, width: 14 },
      { header: componentsCopy.location, width: 18 },
      { header: exportsCopy.colMovements, width: 12 },
    ],
    rows: rows.map((row) => [
      row.name,
      row.type,
      String(row.quantity),
      String(row.minThreshold),
      row.isLowStock ? exportsCopy.componentsAlertLow : exportsCopy.componentsAlertOk,
      row.location?.name ?? "—",
      String(row.movementCount),
    ]),
  };
}

/** LIT-24 : historique complet d'un matériel (mouvements, affectations, emprunts, interventions). */
export async function buildEquipmentHistoryExportTable(
  equipmentId: string,
): Promise<{ table: ExportTable; reference: string }> {
  const { equipment, items } = await listAllEquipmentHistory(equipmentId);

  return {
    reference: equipment.reference,
    table: {
      title: exportsCopy.historyTitle(equipment.reference, equipment.designation),
      subtitle: equipmentHistory.count(items.length),
      sheetName: exportsCopy.historySheet,
      emptyMessage: exportsCopy.historyEmpty,
      columns: [
        { header: equipmentHistory.dateCol, width: 16 },
        { header: equipmentHistory.actionCol, width: 24 },
        { header: equipmentHistory.personCol, width: 18 },
        { header: exportsCopy.colTargetDetails, width: 34 },
      ],
      rows: items.map((entry) => [
        dateTimeFormat.format(new Date(entry.createdAt)),
        equipmentHistory.actions[entry.action] ?? equipmentHistory.fallbackAction,
        entry.actor?.fullName ?? equipmentHistory.systemActor,
        formatHistoryDetails(entry),
      ]),
    },
  };
}

/** LIT-24 : historique des interventions (toutes ou pannes ouvertes uniquement). */
export async function buildInterventionsExportTable(
  onlyOpenBreakdowns: boolean,
): Promise<ExportTable> {
  const items = await listInterventions(onlyOpenBreakdowns ? "OPEN_BREAKDOWNS" : "ALL");

  return {
    title: exportsCopy.interventionsTitle,
    subtitle: onlyOpenBreakdowns
      ? exportsCopy.interventionsOpenBreakdowns
      : exportsCopy.interventionsAll,
    sheetName: exportsCopy.interventionsSheet,
    emptyMessage: exportsCopy.interventionsEmpty,
    columns: [
      { header: equipmentFields.reference, width: 12 },
      { header: exportsCopy.colEquipment, width: 20 },
      { header: maintenanceAdmin.type, width: 12 },
      { header: exportsCopy.colStatus, width: 11 },
      { header: maintenanceAdmin.date, width: 12 },
      { header: exportsCopy.colClosedAt, width: 12 },
      { header: maintenanceAdmin.technicianCol, width: 16 },
      { header: maintenanceAdmin.costCol, width: 12 },
      { header: exportsCopy.colDescriptionResult, width: 28 },
    ],
    rows: items.map((item) => {
      const notes = [item.description, item.result].filter(Boolean).join(" · ") || "—";
      return [
        item.equipment.reference,
        item.equipment.designation,
        item.type === "PREVENTIVE" ? maintenanceAdmin.preventive : maintenanceAdmin.corrective,
        item.status === "OPEN" ? exportsCopy.statusOpen : exportsCopy.statusClosed,
        formatDay(item.date),
        formatDay(item.closedAt),
        item.technician ?? "—",
        formatCost(item.cost),
        notes,
      ];
    }),
  };
}
