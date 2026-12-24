# Conventions d'API — LITAN

Contrat unique des route handlers Next.js (`src/app/api/**`). Toute route qui s'en écarte est refusée en revue.

## URLs

```
/api/<resource>             GET liste, POST création
/api/<resource>/[id]        GET détail, PATCH mise à jour partielle, DELETE
/api/<resource>/[id]/<action>   action métier explicite (rare)
```

Ressources : `users`, `equipment`, `equipment/[id]/assign`, `equipment/[id]/history`, `equipment/[id]/restore`, `categories`, `locations`, `suppliers`, `components`, `components/[id]/movements`, `loans`, `loans/[id]/approve|reject|return`, `interventions`, `maintenance-plans`, `requests`, `requests/[id]/transition`, `audit`, `dashboard`, `notifications/overdue`.

Kebab-case, pluriel, pas de verbe dans le nom sauf action métier explicite (`approve`, `return`, `restore`).

LIT-05 : `DELETE /api/equipment/[id]` archive (204) et `POST /api/equipment/[id]/restore` restaure (200). Un emprunt `PENDING` ou `APPROVED` renvoie `409 EQUIPMENT_ON_LOAN`.

LIT-12 : `POST /api/loans/[id]/return` avec `{ returnCondition: "GOOD" | "BROKEN" }`. `GOOD` remet le matériel `AVAILABLE`, `BROKEN` le laisse `BROKEN`. Seul un emprunt `APPROVED` peut être retourné (sinon `409 INVALID_TRANSITION`).

LIT-13 : `GET /api/equipment/[id]/history` (`equipment:history`, `GUEST` exclu) renvoie la liste paginée du journal en lecture seule, du plus récent au plus ancien (y compris pour un matériel archivé). Aucune route de modification ou suppression n'existe.

LIT-14 : `POST /api/equipment/[id]/assign` (`equipment:assign`, ADMIN uniquement) avec `{ userId }`, `{ teamId }` ou `{ userId: null, teamId: null }` pour retirer l'affectation. Passe le matériel à `ASSIGNED` (ou `AVAILABLE` au retrait) et journalise `EQUIPMENT_ASSIGN` / `EQUIPMENT_UNASSIGN`. Erreurs : `409 EQUIPMENT_ON_LOAN`, `409 EQUIPMENT_NOT_ASSIGNABLE`, `409 INVALID_TRANSITION`.

LIT-23 : `GET /api/maintenance-plans` liste les plans préventifs et `POST /api/maintenance-plans` (`intervention:manage`, ADMIN) crée un plan `{ equipmentId, intervalMonths, lastDoneAt? }` avec `nextDueAt = (lastDoneAt ?? aujourd'hui) + intervalMonths` (1 à 60 mois). Un seul plan actif par matériel (`409 PLAN_ALREADY_EXISTS`), matériel archivé refusé (`409 EQUIPMENT_ARCHIVED`). `PATCH /api/maintenance-plans/[id]` avec `{ isActive }` désactive ou réactive le plan (`404` si inconnu). À l'échéance (`nextDueAt <= maintenant`), le chargement du tableau de bord ou de `/maintenance` crée une intervention `PREVENTIVE OPEN` datée de l'échéance, sans doublon, et journalise `INTERVENTION_PREVENTIVE_DUE`.

LIT-18 : `POST /api/requests` (`request:create`) déclare un besoin `PENDING` ; `GET /api/requests` ne renvoie que les demandes de la session (`requesterId`). LIT-19 : `POST /api/requests/[id]/transition` (`request:transition`) avec `{ status }`. Étapes permises : `PENDING → APPROVED | REJECTED`, `APPROVED → IN_PROGRESS`, `IN_PROGRESS → DELIVERED` ; toute autre renvoie `409 INVALID_TRANSITION`. Chaque transition ajoute `{ status, at, byId }` à `statusHistory`. Un `TEAM_LEAD` est limité aux demandes de son équipe (`403`).

LIT-25 : la validation (`approve`) et le refus (`reject`) d'un emprunt envoient un email au demandeur (`SMTP_HOST` configuré ; sans SMTP, le message est seulement journalisé). `POST /api/notifications/overdue` déclenche l'envoi des rappels de retour en retard (emprunts `APPROVED` dont `endDate` est antérieure au jour UTC courant) et renvoie `{ sent, failed }`. L'opération est idempotente : `Loan.overdueReminderSentAt` empêche un second envoi. Le cron quotidien s'authentifie avec `Authorization: Bearer <NOTIFICATIONS_CRON_SECRET>` ; un administrateur connecté peut aussi la déclencher manuellement. Sans jeton valide ni session ADMIN : `401` ou `403`.

## Réponses

**Succès** — objet seul en détail, enveloppe paginée en liste :

```json
{ "items": [ ... ], "total": 42, "page": 1, "pageSize": 20 }
```

Codes : `200` lecture/mise à jour, `201` création (avec `Location` si possible), `204` suppression.

**Erreur** — enveloppe unique, jamais de `{ error: "..." }` nu :

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Données invalides.",
    "details": [{ "field": "designation", "message": "Champ obligatoire" }]
  }
}
```

`message` est en français (affichable tel quel) ; `code` est stable en anglais et consommé par le client.

| Code | Usage |
| --- | --- |
| 400 | Requête malformée (JSON invalide, paramètre illisible) |
| 401 | Pas de session |
| 403 | Session valide, rôle insuffisant |
| 404 | Ressource absente — **même réponse** pour une ressource d'un autre domaine protégé |
| 409 | Conflit métier : référence en double, chevauchement d'emprunt, stock insuffisant, transition interdite |
| 422 | Corps présent mais invalide (Zod) |
| 423 | Compte verrouillé après échecs de connexion |
| 500 | Bug serveur — message générique, détails dans les logs |

## Validation

Tout corps de requête et tout paramètre de requête passe par un schéma Zod dans `src/lib/validation/<domaine>.ts` :

```ts
export const createEquipmentSchema = z.object({
  reference: z.string().trim().min(1).max(64),
  designation: z.string().trim().min(1).max(255),
  categoryId: z.string().cuid(),
  ...
})
```

Le handler parse, échoue en `422` avec `error.details` issu de `result.error.issues`, puis transmet **les données typées** au service. Aucun accès direct à `request.json()` hors du parse.

Erreurs de service métier : lever `ApiError(code, status, message)` depuis `lib/errors.ts` et laisser un wrapper commun la convertir — les handlers ne construisent pas de `NextResponse.json` d'erreur à la main.

## Authentification et RBAC

Chaque handler non public commence par :

```ts
const session = await auth()
if (!session) throw new ApiError("UNAUTHENTICATED", 401, "Session expirée.")
if (!can(session.user.role, "equipment:write")) throw new ApiError("FORBIDDEN", 403, "Accès refusé.")
```

Matrice de référence (`rbac.ts`) :

| Action | ADMIN | TEAM_LEAD | MEMBER | ASSOCIATE | GUEST |
| --- | --- | --- | --- | --- | --- |
| Consulter le catalogue | ✔ | ✔ | ✔ | ✔ | ✔ |
| Emprunter | ✔ | ✔ | ✔ | ✔ | ✘ |
| Valider / refuser un emprunt | ✔ | ✔ (son équipe) | ✘ | ✘ | ✘ |
| Enregistrer un retour | ✔ | ✔ | ✘ | ✘ | ✘ |
| Gérer l'inventaire (matériel, catégories) | ✔ | ✘ | ✘ | ✘ | ✘ |
| Gérer le stock | ✔ | ✘ | ✘ | ✘ | ✘ |
| Signaler une panne | ✔ | ✔ | ✔ | ✔ | ✘ |
| Gérer les interventions | ✔ | ✘ | ✘ | ✘ | ✘ |
| Demandes internes (créer / suivre) | ✔ | ✔ | ✔ | ✔ | ✘ |
| Faire avancer une demande (LIT-19) | ✔ | ✔ | ✘ | ✘ | ✘ |
| Comptes, rôles, journal, tableau de bord, exports | ✔ | ✘ | ✘ | ✘ | ✘ |

Matrice détaillée : [conception/roles-permissions.md](conception/roles-permissions.md).

Le masquage des actions dans l'UI est un confort ; **la seule vérité est le contrôle serveur**. Une URL interdite doit renvoyer 403 même saisie à la main.

## Listes : pagination, tri, filtres

```
GET /api/equipment?page=1&pageSize=20&sort=-createdAt
    &search=oscillo&categoryId=...&status=AVAILABLE&locationId=...
```

- `page` ≥ 1 (défaut 1), `pageSize` ≤ 100 (défaut 20).
- `sort` : champ Prisma, préfixe `-` pour descendant ; liste blanche par ressource (jamais de `sort` libre vers Prisma).
- `search` : `contains` insensible à la casse sur désignation et référence.
- Les filtres sont combinables et se traduisent en `where` Prisma dans le service, pas dans le handler.
- L'export (LIT-24) réutilise exactement les mêmes paramètres : `/api/equipment/export?<mêmes filtres>`.

## Journalisation

Toute écriture métier réussie appelle `audit({ userId, action, entityType, entityId, payload })` dans la même transaction. Les lectures ne sont pas journalisées ; les connexions le sont (`LOGIN`, `LOGIN_FAILED`, `LOGIN_LOCKED`).

## Textes et i18n

- API : codes en anglais, messages en français.
- UI : textes centralisés dans `src/lib/i18n/fr.ts` et `src/lib/i18n/en.ts` (LIT-26) — aucun texte métier en dur dans un composant. La langue est lue dans le cookie `locale` (`fr` par défaut, `en`) : `getI18n()` côté serveur, `useMessages()` côté client.
- Dates : ISO 8601 en API (`2026-12-05T14:30:00Z`), formatées côté UI (`dd/MM/yyyy`).
