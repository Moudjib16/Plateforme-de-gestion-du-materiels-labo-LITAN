# Architecture — LITAN

Monolithe **Next.js 16 (App Router, TypeScript)**. Une seule application sert l'interface et l'API ; pas de service backend séparé. PostgreSQL 16 en base, Prisma pour l'accès aux données, Auth.js (NextAuth v5) pour l'authentification, Tailwind CSS v4 pour le style.

## Vue d'ensemble

| Couche | Techno | Rôle |
| --- | --- | --- |
| Interface | React 19 (RSC par défaut) + Tailwind | Pages et formulaires, en français |
| Accès données | Prisma | Requêtes typées, transactions |
| Base | PostgreSQL 16 | Source de vérité, contraintes d'intégrité |
| Auth | Auth.js v5, provider Credentials | Session JWT en cookie `httpOnly`, rôle porté par le token |
| Validation | Zod | Formulaires et route handlers |
| Exécution locale | Docker Compose | `db` (Postgres) + `app` (image de production, build multi-étapes) |

## Arborescence

```
src/
  app/
    login/page.tsx                 # écran 1, public (server action signIn uniquement)
    (app)/layout.tsx               # garde de session + navigation filtrée par rôle
    (app)/dashboard/page.tsx       # LIT-22
    (app)/equipment/               # catalogue, fiche, formulaire (LIT-04/05/07/13/16/20)
    (app)/stock/                   # composants et mouvements (LIT-08/09/15)
    (app)/loans/                   # demande + file de validation (LIT-10/11/12)
    (app)/maintenance/             # pannes et interventions (LIT-16/17/23)
    (app)/requests/                # demandes internes (LIT-18/19)
    (app)/audit/page.tsx           # journal (LIT-21)
    (app)/admin/users/             # comptes et rôles (LIT-02/03)
    api/
      auth/[...nextauth]/route.ts  # Auth.js
      <resource>/route.ts          # GET liste, POST création
      <resource>/[id]/route.ts     # GET détail, PATCH, DELETE
    layout.tsx
    page.tsx                       # redirection vers /dashboard ou /login
  components/
    ui/                            # primitives (Button, Input, Table, Dialog…)
    <domaine>/                     # composants propres à un domaine
  auth.ts                          # config Auth.js v5, callbacks, auth()
  proxy.ts                         # garde de session globale (Next 16, ex-middleware)
  lib/
    prisma.ts                      # singleton PrismaClient
    rbac.ts                        # can(role, permission), matrice des droits
    audit.ts                       # journalisation centralisée
    validation/<domaine>.ts        # schémas Zod
    services/<domaine>.ts          # logique métier + transactions
    utils.ts                       # cn(), formatage dates/nombres
  types/                           # augmentations next-auth, types partagés
prisma/
  schema.prisma
  migrations/
  seed.ts
docs/
```

## Flux d'une requête

**Lecture (page)** : navigateur → Server Component → `lib/services/<domaine>.ts` → Prisma → PostgreSQL → HTML rendu. Aucun `fetch` interne.

**Écriture (formulaire)** : Client Component → `POST/PATCH /api/<resource>` → Zod → `auth()` (401 si absent) → `rbac.can()` (403 si refusé) → service (transaction) → journal d'audit → JSON.

**Décision** : les écritures métier passent par des route handlers, pas par des Server Actions — un seul mécanisme d'écriture pour que les mêmes règles servent au web, au futur mobile et aux exports. Exception : `signIn`/`signOut` d'Auth.js, qui sont des Server Actions par conception (`src/app/login/page.tsx`). Les lectures passent directement par les services dans les Server Components — pas de double appel HTTP inutile.

## Authentification et rôles

1. `POST /api/auth/callback/credentials` via `signIn("credentials")`.
2. `authorize()` : vérifie le hash (bcryptjs, coût 12), le compte actif, le verrouillage.
3. 5 échecs → `failedAttempts++` ; au 5e → `lockedUntil = now + 15 min`.
4. Session JWT : `{ id, role, name }`, cookie `httpOnly`, `sameSite=lax`, 30 min d'inactivité (option `maxAge` + `updateAge`).
5. `(app)/layout.tsx` appelle `auth()` et redirige vers `/login` si absent.
6. Chaque service sensible refait le contrôle côté serveur — le masquage du menu n'est qu'un confort d'UI.

Rôles : `ADMIN`, `TEAM_LEAD`, `MEMBER`, `ASSOCIATE`, `GUEST`. Matrice détaillée dans `API-CONVENTIONS.md`.

## Domaines et propriété

| Domaine | Modèles Prisma | Stories | Propriétaire |
| --- | --- | --- | --- |
| Comptes / auth | `User` | LIT-01/02/03 | Kadache |
| Inventaire | `Equipment`, `Category`, `Location`, `Supplier` | LIT-04/05/06/07 | Abdelmoudjib |
| Stock | `Component`, `StockMovement` | LIT-08/09/15 | Kara |
| Emprunts | `Loan`, `Equipment.currentUserId` | LIT-10/11/12/14 | Islem |
| Maintenance | `Intervention`, `MaintenancePlan` | LIT-16/17/23 | Kadache |
| Demandes | `Request` | LIT-18/19 | Islem |
| Pilotage | `AuditLog`, agrégats dashboard | LIT-21/22/24 | Kadache / Kara |

Un domaine possède ses fichiers : `app/(app)/<domaine>/`, `app/api/<resource>/`, `lib/services/<domaine>.ts`, `lib/validation/<domaine>.ts`, `components/<domaine>/`. Une story ne modifie pas le service d'un autre domaine sans revue de son propriétaire.

## Conventions

- Fichiers et dossiers : `kebab-case`. Composants React : `PascalCase` dans le fichier.
- Pas de `"use client"` sur un composant qui ne gère ni état ni événement.
- Toute entrée utilisateur passe par Zod, même côté serveur.
- Toute écriture métier passe par un service, jamais directement depuis une page ou un composant.
- Les transactions Prisma englobent la vérification et l'écriture (`$transaction`) dès qu'une règle dépend d'un état lu.
- Messages UI en français, codes d'erreur API stables en anglais.

## Hors périmètre (assumé)

- Pas de microservices, pas de queue, pas de cache applicatif : le volume (200 matériels, 5 utilisateurs actifs) ne le justifie pas.
- Pas de Server Actions pour la logique métier (seulement l'authentification, voir « Décision »).
- Pas de SSR multi-tenant : un seul laboratoire, une seule base.
