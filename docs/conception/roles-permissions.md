# Matrice des rôles et permissions — LITAN

Matrice de référence des droits par rôle et par action, pour les stories LIT-01 à LIT-26.
Elle complète `docs/API-CONVENTIONS.md` et reflète l'implémentation de `src/lib/rbac.ts`.

Sources :

- Issue #34 — DOC-02 · Matrice des rôles et permissions.
- [`src/lib/rbac.ts`](../../src/lib/rbac.ts) — source de vérité des permissions (15 clés).
- [`docs/API-CONVENTIONS.md`](../API-CONVENTIONS.md) — contrat des route handlers.
- [`docs/DATA-MODEL.md`](../DATA-MODEL.md) — entités et énumération `Role`.

## Définitions des rôles

| Code | Libellé | Définition |
| --- | --- | --- |
| `ADMIN` | Administrateur | Accès complet : comptes, rôles, référentiels, inventaire, stock, interventions, journal, exports, tableau de bord. |
| `TEAM_LEAD` | Responsable d'équipe | Membre avec un périmètre « son équipe » pour valider/refuser les emprunts et faire avancer les demandes ; peut emprunter, signaler, déclarer un besoin, consulter le stock. |
| `MEMBER` | Membre permanent | Utilise le catalogue, emprunte, signale une panne, déclare un besoin, consulte son historique et ses demandes. |
| `ASSOCIATE` | Membre associé | Mêmes droits opérationnels que MEMBER dans la matrice actuelle ; distinction organisationnelle, pas de validation. |
| `GUEST` | Invité | Lecture seule : catalogue, recherche, fiche via QR. Aucun historique, aucun stock, aucun emprunt, aucune demande. |

## Conventions de lecture

- `✓` : action autorisée ; `✗` : action refusée.
- `¹` : limité à « son équipe » (périmètre porté par le service, jamais par la matrice seule).
- « ses demandes » : filtre d'appartenance `requesterId`, pas une permission dédiée.
- **La seule vérité est le contrôle serveur** : le masquage dans l'UI est un confort. Toute route applique
  `requirePermission` et renvoie `403` même si l'URL est saisie à la main.
- Le périmètre « son équipe » ne peut pas être exprimé par la matrice : `rbac.ts` ne connaît que le rôle,
  le service vérifie l'appartenance de la ressource.

## Matrice action × rôle

### Authentification et comptes (LIT-01 à LIT-03)

| # | Action | Story | ADMIN | TEAM_LEAD | MEMBER | ASSOCIATE | GUEST | Portée / permission |
|---|--------|-------|:-----:|:---------:|:------:|:---------:|:-----:|---------------------|
| 1 | Se connecter | LIT-01 | ✓ | ✓ | ✓ | ✓ | ✓ | Auth.js, tous les comptes actifs |
| 2 | Créer un compte | LIT-02 | ✓ | ✗ | ✗ | ✗ | ✗ | `user:manage` |
| 3 | Modifier un compte / rôle | LIT-02 | ✓ | ✗ | ✗ | ✗ | ✗ | `user:manage` |
| 4 | Désactiver un compte | LIT-02 | ✓ | ✗ | ✗ | ✗ | ✗ | `user:manage` |

### Inventaire du matériel (LIT-04 à LIT-07, LIT-13, LIT-14, LIT-20)

| # | Action | Story | ADMIN | TEAM_LEAD | MEMBER | ASSOCIATE | GUEST | Portée / permission |
|---|--------|-------|:-----:|:---------:|:------:|:---------:|:-----:|---------------------|
| 5 | Consulter le catalogue | LIT-03/07 | ✓ | ✓ | ✓ | ✓ | ✓ | `equipment:read` |
| 6 | Rechercher / filtrer le matériel | LIT-07 | ✓ | ✓ | ✓ | ✓ | ✓ | `equipment:read` |
| 7 | Enregistrer un matériel | LIT-04 | ✓ | ✗ | ✗ | ✗ | ✗ | `equipment:write` |
| 8 | Modifier un matériel | LIT-05 | ✓ | ✗ | ✗ | ✗ | ✗ | `equipment:write` |
| 9 | Archiver un matériel | LIT-05 | ✓ | ✗ | ✗ | ✗ | ✗ | `equipment:write` |
| 10 | Gérer les référentiels (catégories, emplacements, fournisseurs) | LIT-06 | ✓ | ✗ | ✗ | ✗ | ✗ | `equipment:write` |
| 11 | Consulter l'historique d'un matériel | LIT-13 | ✓ | ✓ | ✓ | ✓ | ✗ | `equipment:read` — **écart** : `equipment:read` inclut GUEST ; restreindre l'historique aux 4 autres rôles |
| 12 | Affecter durablement un matériel | LIT-14 | ✓ | ✗ | ✗ | ✗ | ✗ | `equipment:assign` |
| 13 | Imprimer une étiquette QR | LIT-20 | ✓ | ✗ | ✗ | ✗ | ✗ | `equipment:write` — pas de permission dédiée (écart) |
| 14 | Ouvrir une fiche via QR | LIT-20 | ✓ | ✓ | ✓ | ✓ | ✓ | `equipment:read` (fiche seule, sans historique pour GUEST) |

### Stock des composants (LIT-08, LIT-09, LIT-15)

| # | Action | Story | ADMIN | TEAM_LEAD | MEMBER | ASSOCIATE | GUEST | Portée / permission |
|---|--------|-------|:-----:|:---------:|:------:|:---------:|:-----:|---------------------|
| 15 | Consulter le stock | LIT-08 | ✓ | ✓ | ✓ | ✓ | ✗ | `stock:read` |
| 16 | Enregistrer une entrée de stock | LIT-08 | ✓ | ✗ | ✗ | ✗ | ✗ | `stock:write` |
| 17 | Enregistrer une sortie de stock | LIT-08 | ✓ | ✗ | ✗ | ✗ | ✗ | `stock:write` |
| 18 | Emprunter un composant | LIT-09 | ✓ | ✓ | ✓ | ✓ | ✗ | `loan:request` |
| 19 | Retourner un composant | LIT-09 | ✓ | ✓ | ✗ | ✗ | ✗ | `loan:return` |
| 20 | Régler le seuil minimal | LIT-15 | ✓ | ✗ | ✗ | ✗ | ✗ | `stock:write` |
| 21 | Voir l'alerte de stock faible | LIT-15 | ✓ | ✓ | ✓ | ✓ | ✗ | `stock:read` — visibilité ; le seuil reste ADMIN |

### Emprunts (LIT-10 à LIT-12)

| # | Action | Story | ADMIN | TEAM_LEAD | MEMBER | ASSOCIATE | GUEST | Portée / permission |
|---|--------|-------|:-----:|:---------:|:------:|:---------:|:-----:|---------------------|
| 22 | Demander un emprunt | LIT-10 | ✓ | ✓ | ✓ | ✓ | ✗ | `loan:request` |
| 23 | Valider un emprunt | LIT-11 | ✓ | ✓¹ | ✗ | ✗ | ✗ | `loan:validate` ; ¹ son équipe |
| 24 | Refuser un emprunt | LIT-11 | ✓ | ✓¹ | ✗ | ✗ | ✗ | `loan:validate` ; ¹ son équipe |
| 25 | Enregistrer un retour | LIT-12 | ✓ | ✓ | ✗ | ✗ | ✗ | `loan:return` |

### Maintenance (LIT-16, LIT-17, LIT-23)

| # | Action | Story | ADMIN | TEAM_LEAD | MEMBER | ASSOCIATE | GUEST | Portée / permission |
|---|--------|-------|:-----:|:---------:|:------:|:---------:|:-----:|---------------------|
| 26 | Signaler une panne | LIT-16 | ✓ | ✓ | ✓ | ✓ | ✗ | `maintenance:report` |
| 27 | Enregistrer une intervention | LIT-17 | ✓ | ✗ | ✗ | ✗ | ✗ | `intervention:manage` |
| 28 | Clôturer une intervention | LIT-17 | ✓ | ✗ | ✗ | ✗ | ✗ | `intervention:manage` |
| 29 | Planifier une maintenance préventive | LIT-23 | ✓ | ✗ | ✗ | ✗ | ✗ | `intervention:manage` — pas de permission dédiée (écart) |

### Demandes internes (LIT-18, LIT-19)

| # | Action | Story | ADMIN | TEAM_LEAD | MEMBER | ASSOCIATE | GUEST | Portée / permission |
|---|--------|-------|:-----:|:---------:|:------:|:---------:|:-----:|---------------------|
| 30 | Déclarer un besoin | LIT-18 | ✓ | ✓ | ✓ | ✓ | ✗ | `request:create` |
| 31 | Consulter ses demandes | LIT-18 | ✓ | ✓ | ✓ | ✓ | ✗ | `request:create` + filtre `requesterId` ; pas de `request:read` (écart) |
| 32 | Valider une demande | LIT-19 | ✓ | ✗ | ✗ | ✗ | ✗ | `request:validate` — **écart** : LIT-19 confie la validation au responsable d'équipe (décision 6) |
| 33 | Faire avancer une demande | LIT-19 | ✓ | ✓ | ✗ | ✗ | ✗ | `request:transition` |

### Pilotage (LIT-21, LIT-22, LIT-24, LIT-25, LIT-26)

| # | Action | Story | ADMIN | TEAM_LEAD | MEMBER | ASSOCIATE | GUEST | Portée / permission |
|---|--------|-------|:-----:|:---------:|:------:|:---------:|:-----:|---------------------|
| 34 | Consulter le tableau de bord | LIT-22 | ✓ | ✗ | ✗ | ✗ | ✗ | Pas de `dashboard:read` (écart) |
| 35 | Consulter / filtrer le journal | LIT-21 | ✓ | ✗ | ✗ | ✗ | ✗ | `audit:read` |
| 36 | Exporter l'inventaire | LIT-24 | ✓ | ✗ | ✗ | ✗ | ✗ | Pas de `export:read` (écart) |
| 37 | Exporter les historiques | LIT-24 | ✓ | ✗ | ✗ | ✗ | ✗ | Pas de `export:read` (écart) |
| 38 | Recevoir un e-mail de décision | LIT-25 | ✓ | ✓ | ✓ | ✓ | ✗ | Système, destinataire = demandeur |
| 39 | Recevoir un rappel de retard | LIT-25 | ✓ | ✓ | ✓ | ✓ | ✗ | Système, destinataire = demandeur |
| 40 | Choisir la langue | LIT-26 | ✓ | ✓ | ✓ | ✓ | ✓ | Préférence utilisateur, sans permission RBAC |

## Correspondance avec `rbac.ts`

| Permission | Rôles | Lignes de la matrice |
|------------|-------|----------------------|
| `equipment:read` | ADMIN, TEAM_LEAD, MEMBER, ASSOCIATE, GUEST | 5, 6, 11, 14 |
| `equipment:write` | ADMIN | 7–10, 13 |
| `equipment:assign` | ADMIN | 12 |
| `stock:read` | ADMIN, TEAM_LEAD, MEMBER, ASSOCIATE | 15, 21 |
| `stock:write` | ADMIN | 16, 17, 20 |
| `loan:request` | ADMIN, TEAM_LEAD, MEMBER, ASSOCIATE | 18, 22 |
| `loan:validate` | ADMIN, TEAM_LEAD | 23, 24 |
| `loan:return` | ADMIN, TEAM_LEAD | 19, 25 |
| `maintenance:report` | ADMIN, TEAM_LEAD, MEMBER, ASSOCIATE | 26 |
| `intervention:manage` | ADMIN | 27–29 |
| `request:create` | ADMIN, TEAM_LEAD, MEMBER, ASSOCIATE | 30, 31 |
| `request:validate` | ADMIN | 32 |
| `request:transition` | ADMIN, TEAM_LEAD | 33 |
| `audit:read` | ADMIN | 35 |
| `user:manage` | ADMIN | 2–4 |

### Écarts assumés

- **Ligne 11 — historique et GUEST** : l'historique doit exclure GUEST, mais `equipment:read` inclut GUEST.
  Correctif attendu côté service (restreindre l'historique à ADMIN/TEAM_LEAD/MEMBER/ASSOCIATE) ; aucun code
  n'est modifié dans cette PR.
- **Ligne 12 — affectation durable** : couverte par la permission dédiée `equipment:assign` (`ADMIN` uniquement).
- **Ligne 13 — impression QR** : pas de permission dédiée ; utilise `equipment:write`.
- **Ligne 29 — maintenance préventive** : pas de permission dédiée ; utilise `intervention:manage`.
- **Ligne 31 — lecture des demandes** : pas de `request:read` ; utilise le filtre d'appartenance `requesterId`.
- **Ligne 32 — validation des demandes** : LIT-19 confie la validation au responsable d'équipe, mais
  `request:validate` est réservé à ADMIN ; TEAM_LEAD peut seulement faire avancer une demande (`request:transition`).
- **Ligne 34 — tableau de bord** : pas de `dashboard:read`.
- **Lignes 36–37 — exports** : pas de `export:read`.
- **Lignes 38–39 — notifications** : actions système, aucune clé RBAC.

## Traçabilité des stories

| Story | Lignes de la matrice | Note |
|-------|----------------------|------|
| LIT-01 | 1 | |
| LIT-02 | 2–4 | |
| LIT-03 | Toutes les lignes + section « Conventions de lecture » (contrôle serveur) | Story transversale : le contrôle serveur applique la matrice à chaque action |
| LIT-04 | 7 | |
| LIT-05 | 8–9 | |
| LIT-06 | 10 | |
| LIT-07 | 5–6 | |
| LIT-08 | 15–17 | |
| LIT-09 | 18–19 | Mise à jour automatique = règle de service, pas une action UI |
| LIT-10 | 22 | |
| LIT-11 | 23–24 | |
| LIT-12 | 25 | |
| LIT-13 | 11 | GUEST exclu |
| LIT-14 | 12 | |
| LIT-15 | 20–21 | |
| LIT-16 | 26 | |
| LIT-17 | 27–28 | |
| LIT-18 | 30–31 | |
| LIT-19 | 32–33 | Validation par TEAM_LEAD : écart (ligne 32) |
| LIT-20 | 13–14 | |
| LIT-21 | 35 | |
| LIT-22 | 34 | |
| LIT-23 | 29 | |
| LIT-24 | 36–37 | |
| LIT-25 | 38–39 | |
| LIT-26 | 40 | |

## Décisions à confirmer

1. **ASSOCIATE = MEMBER** : mêmes droits opérationnels, aucune validation. La distinction est
   organisationnelle ; toute divergence future se traduit par une nouvelle permission dans `rbac.ts`.
2. **Périmètre « son équipe »** : `TEAM_LEAD` valide/refuse et fait avancer les demandes de son équipe
   uniquement. L'appartenance se vérifie dans le service, pas dans la matrice.
3. **Historique et GUEST** : GUEST est exclu de l'historique (ligne 11). Cet écart avec `equipment:read`
   est documenté et sera corrigé côté service, hors de cette PR.
4. **Écarts de permissions** : les lignes 13, 29, 31, 34, 36–37, 38–39 réutilisent une permission
   existante ou n'ont pas de clé RBAC. Aucune permission n'est inventée ici.
5. **Retours** : seuls ADMIN et TEAM_LEAD enregistrent un retour (matériel ou composant), y compris
   pour un emprunt demandé par un MEMBER ou un ASSOCIATE. Règle actuelle confirmée ; à revoir si le
   produit souhaite autoriser l'auto-retour.
6. **Validation des demandes (LIT-19)** : la story confie la validation au responsable d'équipe, mais
   `request:validate` est réservé à ADMIN (ligne 32). À trancher par le PO : étendre `request:validate`
   à TEAM_LEAD (périmètre « son équipe », vérifié dans le service) ou amender LIT-19.
