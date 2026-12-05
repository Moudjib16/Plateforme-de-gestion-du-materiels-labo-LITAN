// Règles d'authentification partagées entre le serveur (authorize) et le texte affiché.
// Source unique : si une valeur change ici, l'UI et le verrouillage changent ensemble.
export const AUTH_POLICY = {
  maxAttempts: 5,
  lockMinutes: 15,
  sessionMinutes: 30,
} as const;
