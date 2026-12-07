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
  save: "Enregistrer les modifications",
  saving: "Enregistrement…",
  loanLockedHint: "Matériel emprunté : le statut et le détenteur se gèrent depuis l'emprunt.",
  cancel: "Annuler",
  fixErrors: "Corrigez les champs signalés.",
  sessionExpired: "Session expirée. Reconnectez-vous puis recommencez.",
  network: "Connexion au serveur impossible. Vérifiez le réseau et réessayez.",
  unknown: "L'enregistrement a échoué. Réessayez dans un instant.",
} as const;

export const equipmentDetail = {
  eyebrow: "Inventaire",
  back: "Retour au catalogue",
  archivedNotice:
    "Ce matériel est archivé : il ne figure plus dans le catalogue, mais son historique reste consultable.",
  archive: "Archiver",
  archiving: "Archivage…",
  restore: "Restaurer",
  restoring: "Restauration…",
  confirmArchive: (reference: string) =>
    `Archiver ${reference} ? Il quittera le catalogue mais restera consultable dans l'historique.`,
  confirmRestore: (reference: string) =>
    `Restaurer ${reference} ? Il réapparaîtra dans le catalogue.`,
  confirm: "Confirmer",
  cancel: "Annuler",
  archiveFailed: "L'archivage a échoué. Réessayez dans un instant.",
  restoreFailed: "La restauration a échoué. Réessayez dans un instant.",
  sessionExpired: "Session expirée. Reconnectez-vous puis recommencez.",
  detailTitle: "Informations",
  editTitle: "Modifier le matériel",
  editSubtitle: "Corrigez les informations sans archiver le matériel.",
  none: "—",
  noNote: "Aucune note.",
} as const;

export const userFields = {
  username: "Identifiant",
  fullName: "Nom complet",
  email: "Email",
  password: "Mot de passe",
  role: "Rôle",
  teamId: "Équipe",
} as const;

export const accounts = {
  nav: "Comptes",
  eyebrow: "Administration",
  title: "Comptes et rôles",
  summary: (total: number, active: number, admins: number) =>
    `${total} ${total <= 1 ? "compte" : "comptes"} · ${active} ${active <= 1 ? "actif" : "actifs"} · ${admins} ${admins <= 1 ? "administrateur" : "administrateurs"}`,
  createTitle: "Créer un compte",
  editTitle: (username: string) => `Modifier le compte ${username}`,
  subtitle: "Les champs marqués * sont obligatoires.",
  usernameHint: "Unique, sans espace. Enregistré en minuscules, ne change plus ensuite.",
  passwordHint: "8 caractères minimum. À transmettre à la personne, qui pourra se connecter tout de suite.",
  passwordEditHint: "Laisser vide pour garder le mot de passe actuel.",
  noTeam: "Aucune équipe",
  create: "Créer le compte",
  creating: "Création…",
  save: "Enregistrer",
  saving: "Enregistrement…",
  cancel: "Annuler",
  created: (username: string) => `Compte ${username} créé.`,
  saved: (username: string) => `Compte ${username} modifié.`,
  roleNotice:
    "Un changement de rôle ou une désactivation s'applique dès la requête suivante de la personne concernée.",
  listTitle: "Comptes existants",
  listHint: "Le rôle détermine ce que la personne voit. Le contrôle réel se fait côté serveur.",
  state: "État",
  actions: "Actions",
  active: "Actif",
  inactive: "Désactivé",
  you: "vous",
  edit: "Modifier",
  editLabel: (username: string) => `Modifier le compte ${username}`,
  deactivate: "Désactiver",
  reactivate: "Réactiver",
  confirmDeactivate: (username: string) => `Désactiver ${username} ? La personne est déconnectée.`,
  confirm: "Confirmer",
  empty: "Aucun compte.",
  notFound: "Ce compte n'existe plus.",
  pagination: "Pagination des comptes",
  fixErrors: "Corrigez les champs signalés.",
  sessionExpired: "Session expirée. Reconnectez-vous puis recommencez.",
  network: "Connexion au serveur impossible. Vérifiez le réseau et réessayez.",
  unknown: "L'opération a échoué. Réessayez dans un instant.",
  none: "—",
} as const;

export const referentials = {
  nav: "Référentiels",
  eyebrow: "Administration",
  title: "Référentiels",
  subtitle:
    "Les listes du formulaire matériel. Une entrée utilisée s'archive, elle ne se supprime pas.",
  categories: "Catégories",
  locations: "Emplacements",
  suppliers: "Fournisseurs",
  create: "Ajouter",
  creating: "Ajout…",
  creatingIn: (label: string) => `Ajouter dans « ${label} »`,
  name: "Nom",
  contact: "Contact",
  usage: "Utilisé par",
  usageCount: (count: number) =>
    count === 0 ? "Aucun objet" : count <= 1 ? "1 objet" : `${count} objets`,
  state: "État",
  active: "Actif",
  archived: "Archivé",
  actions: "Actions",
  archive: "Archiver",
  restore: "Restaurer",
  remove: "Supprimer",
  confirmRemove: (name: string) => `Supprimer « ${name} » ? Cette action est définitive.`,
  confirm: "Confirmer",
  cancel: "Annuler",
  empty: "Aucune entrée. Ajoutez la première.",
  inUse: "Utilisé : archivez-le au lieu de le supprimer.",
  created: (name: string) => `« ${name} » ajouté.`,
  archivedMessage: (name: string) => `« ${name} » archivé.`,
  restoredMessage: (name: string) => `« ${name} » restauré.`,
  removedMessage: (name: string) => `« ${name} » supprimé.`,
  sessionExpired: "Session expirée. Reconnectez-vous puis recommencez.",
  network: "Connexion au serveur impossible. Vérifiez le réseau et réessayez.",
  unknown: "L'opération a échoué. Réessayez dans un instant.",
  fixErrors: "Corrigez le champ signalé.",
  none: "—",
} as const;
