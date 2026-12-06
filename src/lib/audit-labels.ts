export const ACTION_LABELS: Record<string, string> = {
  LOGIN: "Connexion",
  LOGIN_FAILED: "Connexion refusée",
  LOGIN_LOCKED: "Compte verrouillé",
  CREATE: "Création",
  UPDATE: "Modification",
  USER_CREATE: "Création de compte",
  USER_UPDATE: "Modification de compte",
  EQUIPMENT_CREATE: "Création de matériel",
  EQUIPMENT_UPDATE: "Modification de matériel",
  EQUIPMENT_ARCHIVE: "Archivage de matériel",
  EQUIPMENT_ASSIGN: "Affectation de matériel",
  COMPONENT_CREATE: "Création de composant",
  COMPONENT_UPDATE: "Modification de composant",
  STOCK_IN: "Entrée de stock",
  STOCK_OUT: "Sortie de stock",
  LOAN_REQUEST: "Demande d'emprunt",
  LOAN_APPROVE: "Validation d'emprunt",
  LOAN_REJECT: "Refus d'emprunt",
  LOAN_RETURN: "Retour d'emprunt",
  INTERVENTION_REPORT: "Signalement de panne",
  INTERVENTION_CLOSE: "Clôture d'intervention",
  MAINTENANCE_PLAN_CREATE: "Création de plan de maintenance",
  REQUEST_CREATE: "Création de demande",
  REQUEST_TRANSITION: "Changement d'état d'une demande",
  CATEGORY_CREATE: "Création de catégorie",
  CATEGORY_DELETE: "Suppression de catégorie",
  LOCATION_CREATE: "Création d'emplacement",
  LOCATION_DELETE: "Suppression d'emplacement",
  SUPPLIER_CREATE: "Création de fournisseur",
  SUPPLIER_DELETE: "Suppression de fournisseur",
};

export const ENTITY_LABELS: Record<string, string> = {
  User: "Compte",
  Equipment: "Matériel",
  Component: "Composant",
  StockMovement: "Mouvement de stock",
  Loan: "Emprunt",
  Intervention: "Intervention",
  MaintenancePlan: "Plan de maintenance",
  Request: "Demande",
  Category: "Catégorie",
  Location: "Emplacement",
  Supplier: "Fournisseur",
};

export function actionLabel(action: string) {
  return ACTION_LABELS[action] ?? action;
}

export function entityLabel(entityType: string) {
  return ENTITY_LABELS[entityType] ?? entityType;
}
