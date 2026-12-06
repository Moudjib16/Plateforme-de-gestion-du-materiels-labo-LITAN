import type { EquipmentStatus, Role } from "@prisma/client";

// Textes de l'interface (docs/API-CONVENTIONS.md, « Textes et i18n »). `en.ts` viendra avec LIT-26.

export const roleLabels = {
  ADMIN: "Administrateur",
  TEAM_LEAD: "Responsable d'équipe",
  MEMBER: "Membre permanent",
  ASSOCIATE: "Membre associé",
  GUEST: "Invité",
} as const satisfies Record<Role, string>;

export const equipmentStatusLabels = {
  AVAILABLE: "Disponible",
  LOANED: "Emprunté",
  ASSIGNED: "Affecté",
  MAINTENANCE: "En maintenance",
  BROKEN: "En panne",
  ARCHIVED: "Archivé",
} as const satisfies Record<EquipmentStatus, string>;

export const app = {
  signOut: "Déconnexion",
  accessDenied: "Accès refusé",
  accessDeniedText: "Votre rôle ne permet pas d'ouvrir cette page.",
  loading: "Chargement…",
  errorTitle: "Cette page n'a pas pu s'afficher",
  errorText: "Le serveur n'a pas répondu comme prévu. Réessayez dans un instant.",
  retry: "Réessayer",
} as const;

export const equipmentFields = {
  designation: "Désignation",
  reference: "Référence",
  categoryId: "Catégorie",
  supplierId: "Fournisseur",
  acquisitionDate: "Date d'acquisition",
  locationId: "Localisation",
  status: "État",
  currentUserId: "Utilisateur actuel",
  notes: "Notes",
} as const;

export const catalogue = {
  eyebrow: "Inventaire",
  title: "Catalogue",
  count: (total: number) => (total <= 1 ? `${total} matériel` : `${total} matériels`),
  add: "Ajouter un matériel",
  created: (reference: string) => `Matériel ${reference} enregistré.`,
  emptyTitle: "Aucun matériel enregistré.",
  emptyAdmin: "Ajoutez le premier avec « Ajouter un matériel ».",
  emptyOther: "L'inventaire sera visible ici dès qu'un administrateur l'aura saisi.",
  pagination: "Pagination du catalogue",
  page: (page: number, pages: number) => `Page ${page} sur ${pages}`,
  previous: "Précédente",
  next: "Suivante",
  none: "—",
} as const;

export const equipmentForm = {
  eyebrow: "Inventaire",
  title: "Nouveau matériel",
  subtitle: "Les champs marqués * sont obligatoires.",
  identification: "Identification",
  acquisition: "Acquisition et localisation",
  assignment: "Affectation",
  referenceHint: "Unique. Enregistrée en majuscules.",
  currentUserHint: "À renseigner seulement si l'état est « Affecté ».",
  notesHint: "Facultatif. Accessoires livrés, numéro de série du constructeur…",
  notSet: "Non renseigné",
  nobody: "Personne",
  choose: "Choisir…",
  noCategory:
    "Aucune catégorie active. Il faut au moins une catégorie pour enregistrer un matériel.",
  submit: "Enregistrer",
  submitting: "Enregistrement…",
  cancel: "Annuler",
  fixErrors: "Corrigez les champs signalés.",
  sessionExpired: "Session expirée. Reconnectez-vous puis recommencez.",
  network: "Connexion au serveur impossible. Vérifiez le réseau et réessayez.",
  unknown: "L'enregistrement a échoué. Réessayez dans un instant.",
} as const;
